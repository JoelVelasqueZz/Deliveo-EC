// permisos: cada ruta rechaza a quien no debe entrar. flujos: lo normal sigue funcionando.
// Cada prueba devuelve [funciona, detalle].
const fs = require('fs');
const path = require('path');
const T = require('./entorno');
const { entrarConGoogle } = require('./ataques');
const { pedir, crearUsuario, crearProducto, crearPedido, crearPago, crearCupon, pedidoDe, PUERTOS, CLAVE } = T;

const ID = '00000000-0000-4000-8000-000000000000';
const comprobar = (condicion, mensaje) => { if (!condicion) throw new Error(mensaje); };
const ok = (r, estado = 200) => { comprobar(r.estado === estado, `se esperaba HTTP ${estado} y llego ${r.estado}: ${r.texto.slice(0, 200)}`); return r.datos; };

// Lee las rutas del propio codigo, para que una ruta nueva sin proteger haga fallar la prueba.
function todasLasRutas(backend) {
  const rutas = [];
  for (const servicio of Object.keys(PUERTOS).filter((s) => s !== 'api-gateway')) {
    const src = path.join(backend, servicio, 'src');
    const index = fs.readFileSync(path.join(src, 'index.js'), 'utf8');
    for (const [, prefijo, variable] of index.matchAll(/app\.use\('(\/api[^']*)', (\w+)\)/g)) {
      const archivo = index.match(new RegExp(`const ${variable} = require\\('\\./routes/(\\w+)'\\)`))[1];
      const codigo = fs.readFileSync(path.join(src, 'routes', `${archivo}.js`), 'utf8');
      for (const [, metodo, ruta] of codigo.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
        rutas.push({ servicio, metodo: metodo.toUpperCase(), ruta: (prefijo + ruta).replace(/\/$/, '').replace(/:\w+/g, ID) });
      }
    }
  }
  return rutas;
}
const PUBLICAS = [
  /^POST \/api\/auth\/(register|login|refresh-token|logout|google\/exchange)$/, /^GET \/api\/auth\/google(\/callback)?$/,
  /^POST \/api\/auth\/2fa\/(generate|verify)$/, /^POST \/api\/auth\/totp\/verify$/, /^POST \/api\/auth\/password-reset\/(request|verify|reset)$/,
  /^GET \/api\/menu\/(categories|products)/, /^POST \/api\/orders\/confirm-payment$/, /^POST \/api\/payments\/webhook$/,
];
const esPublica = (r) => PUBLICAS.some((p) => p.test(`${r.metodo} ${r.ruta}`));
const soloAdmin = (r) => /^\/api\/(admin|reports|users|menu\/admin|auth\/admin)(\/|$)/.test(r.ruta) || r.ruta.endsWith('/refund');
const soloReparto = (r) => r.ruta.startsWith('/api/delivery/');
const cuerpoDe = (r) => (r.metodo === 'GET' ? {} : { cuerpo: {} });

const permisos = [
  ['P1', 'Sin sesion, todas las rutas privadas responden 401 (por el gateway y directo al servicio)', async (e) => {
    const rutas = todasLasRutas(e.backend).filter((r) => !esPublica(r));
    comprobar(rutas.length > 50, `solo se detectaron ${rutas.length} rutas`);
    const malas = [];
    for (const r of rutas) {
      const gw = await pedir(r.metodo, r.ruta, cuerpoDe(r));
      const dir = await pedir(r.metodo, `http://127.0.0.1:${PUERTOS[r.servicio]}${r.ruta}`, cuerpoDe(r));
      if (gw.estado !== 401 || dir.estado !== 401) malas.push(`${r.metodo} ${r.ruta} (${gw.estado}/${dir.estado})`);
    }
    return [malas.length === 0, malas.length ? malas.join('; ') : `${rutas.length} rutas privadas`];
  }],
  ['P2', 'Las rutas de administrador rechazan a clientes y repartidores', async (e) => {
    const rutas = todasLasRutas(e.backend).filter(soloAdmin);
    const c = await crearUsuario(e); const d = await crearUsuario(e, { role: 'delivery' }); const malas = [];
    for (const r of rutas) for (const u of [c, d]) {
      const x = await pedir(r.metodo, `http://127.0.0.1:${PUERTOS[r.servicio]}${r.ruta}`, { token: u.token, ...cuerpoDe(r) });
      if (x.estado !== 403) malas.push(`${u.role} ${r.metodo} ${r.ruta} (${x.estado})`);
    }
    return [malas.length === 0 && rutas.length > 20, malas.length ? malas.join('; ') : `${rutas.length} rutas`];
  }],
  ['P3', 'Las rutas de reparto rechazan a clientes y administradores', async (e) => {
    const rutas = todasLasRutas(e.backend).filter(soloReparto);
    const c = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const malas = [];
    for (const r of rutas) for (const u of [c, a]) {
      const x = await pedir(r.metodo, r.ruta, { token: u.token, ...cuerpoDe(r) });
      if (x.estado !== 403) malas.push(`${u.role} ${r.metodo} ${r.ruta} (${x.estado})`);
    }
    return [malas.length === 0 && rutas.length === 6, malas.length ? malas.join('; ') : `${rutas.length} rutas`];
  }],
  ['P4', 'Nadie ve ni cambia datos de otro usuario', async (e) => {
    const v = await crearUsuario(e); const x = await crearUsuario(e); const q = (sql, p) => e.pool.query(sql, p).then((r) => r.rows[0]);
    const pend = await crearPedido(e, v); const camino = await crearPedido(e, v, { status: 'delivering' }); await crearPago(e, pend);
    const dir = await q(`INSERT INTO addresses (user_id,street,city) VALUES ($1,'Calle Secreta','C') RETURNING *`, [v.id]);
    const tar = await q(`INSERT INTO saved_cards (user_id,card_type,last_four_digits,cardholder_name,expiry_month,expiry_year) VALUES ($1,'visa','9876','Titular',1,2040) RETURNING *`, [v.id]);
    const not = await q(`INSERT INTO notifications (user_id,type,title,message) VALUES ($1,'t','Aviso Privado','m') RETURNING *`, [v.id]);
    const foto = async () => JSON.stringify(await Promise.all(['orders', 'payments', 'addresses', 'saved_cards', 'notifications', 'favorites', 'users'].map(async (t) =>
      (await e.pool.query(`SELECT * FROM ${t} WHERE ${t === 'users' ? 'id' : t === 'payments' ? 'order_id' : 'user_id'}=$1 ORDER BY id`, [t === 'payments' ? pend.id : v.id])).rows)));
    const antes = await foto(); const malas = [];
    const intentos = [
      ['GET', `/api/orders/${pend.id}`], ['PATCH', `/api/orders/${pend.id}/cancel`, {}], ['PATCH', `/api/orders/${camino.id}/confirm-delivery`, {}], ['PATCH', `/api/orders/${pend.id}/status`, { status: 'ready' }],
      ['GET', `/api/orders/user/${v.id}/stats`], ['GET', `/api/payments/order/${pend.id}`], ['POST', '/api/payments', { order_id: pend.id, payment_method: 'cash' }],
      ['PATCH', `/api/addresses/${dir.id}`, { street: 'x', city: 'x' }], ['PATCH', `/api/addresses/${dir.id}/default`, {}], ['DELETE', `/api/addresses/${dir.id}`],
      ['PATCH', `/api/cards/${tar.id}/default`, {}], ['DELETE', `/api/cards/${tar.id}`], ['PATCH', `/api/notifications/${not.id}/read`, {}], ['DELETE', `/api/notifications/${not.id}`],
      ['GET', '/api/orders'], ['GET', '/api/addresses'], ['GET', '/api/cards'], ['GET', '/api/notifications'], ['GET', '/api/payments/user'], ['GET', '/api/coupons/history'],
      ['PATCH', '/api/auth/profile', { name: 'yo', id: v.id, userId: v.id, role: 'admin' }],
    ];
    for (const [m, ruta, cuerpo] of intentos) {
      const r = await pedir(m, ruta, { token: x.token, ...(cuerpo && { cuerpo }) });
      if (/Calle Secreta|9876|Aviso Privado/.test(r.texto) || r.texto.includes(v.id) || r.texto.includes(v.email)) malas.push(`${m} ${ruta} muestra datos`);
    }
    if (await foto() !== antes) malas.push('cambiaron datos de la victima');
    const yo = await q('SELECT role FROM users WHERE id=$1', [x.id]); if (yo.role !== 'customer') malas.push('el perfil permite subirse de rol');
    return [malas.length === 0, malas.length ? malas.join('; ') : `${intentos.length} intentos`];
  }],
  ['P5', 'Un repartidor no toca pedidos ajenos ni les pone cualquier estado', async (e) => {
    const v = await crearUsuario(e); const d1 = await crearUsuario(e, { role: 'delivery' }); const d2 = await crearUsuario(e, { role: 'delivery' });
    const o = await crearPedido(e, v, { status: 'ready', delivery_person_id: d1.id });
    const rs = [
      await pedir('PATCH', `/api/orders/${o.id}/status`, { token: d2.token, cuerpo: { status: 'delivering' } }),
      await pedir('PATCH', `/api/delivery/mark-delivering/${o.id}`, { token: d2.token }),
      await pedir('PATCH', `/api/orders/${o.id}/status`, { token: d1.token, cuerpo: { status: 'cancelled' } }),
      await pedir('PATCH', `/api/orders/${o.id}/status`, { token: d1.token, cuerpo: { status: 'delivered' } }),
    ];
    const s = (await e.pool.query('SELECT status FROM orders WHERE id=$1', [o.id])).rows[0].status;
    return [s === 'ready' && rs.every((r) => r.estado >= 400), rs.map((r) => r.estado).join(', ')];
  }],
  ['P6', 'Al desactivar o cambiar de rol a alguien, sus sesiones se cierran', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' }); const rs = [];
    for (const [ruta, cuerpo] of [['status', { is_active: false }], ['role', { role: 'admin' }]]) {
      const u = await crearUsuario(e);
      const { refreshToken } = ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: CLAVE } }));
      ok(await pedir('PATCH', `/api/users/${u.id}/${ruta}`, { token: a.token, cuerpo }));
      if (ruta === 'status') await e.pool.query('UPDATE users SET is_active=true WHERE id=$1', [u.id]);
      rs.push((await pedir('POST', '/api/auth/refresh-token', { cuerpo: { refreshToken } })).estado);
    }
    return [rs.every((x) => x === 401), rs.join(', ')];
  }],
  ['P7', 'Los reportes no devuelven errores internos de la base', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' });
    const r = await pedir('GET', '/api/reports/sales?startDate=zzz&endDate=zzz', { token: a.token });
    return [r.estado >= 400 && !r.datos.details && !/sintaxis|syntax|timestamp/i.test(r.texto), `HTTP ${r.estado} ${r.texto}`];
  }],
];

const flujos = [
  ['F1', 'Registro, perfil, renovar la sesion y cerrarla', async () => {
    const email = 'nueva@prueba.invalid';
    const r = ok(await pedir('POST', '/api/auth/register', { cuerpo: { email, password: CLAVE, name: 'Nueva', phone: '099', role: 'admin' } }), 201);
    comprobar(r.user.role === 'customer', 'el registro permite elegir el rol');
    comprobar(ok(await pedir('GET', '/api/auth/profile', { token: r.accessToken })).user.email === email, 'perfil incorrecto');
    ok(await pedir('PATCH', '/api/auth/profile', { token: r.accessToken, cuerpo: { name: 'Otro nombre' } }));
    const n = ok(await pedir('POST', '/api/auth/refresh-token', { cuerpo: { refreshToken: r.refreshToken } }));
    ok(await pedir('GET', '/api/orders', { token: n.accessToken }));
    ok(await pedir('POST', '/api/auth/logout', { cuerpo: { refreshToken: r.refreshToken } }));
    ok(await pedir('POST', '/api/auth/refresh-token', { cuerpo: { refreshToken: r.refreshToken } }), 401);
    return [true, 'la sesion cerrada no se puede renovar'];
  }],
  ['F2', 'Inicio de sesion normal y contrasena incorrecta', async (e) => {
    const u = await crearUsuario(e);
    const r = ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email.toUpperCase(), password: CLAVE } }));
    ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: 'otra' } }), 401);
    ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: { $ne: 1 }, password: ['x'] } }), 400);
    return [!!r.accessToken && !!r.refreshToken, 'ok'];
  }],
  ['F3', 'Dos pasos por correo, con reenvio y codigo equivocado', async (e) => {
    const u = await crearUsuario(e);
    ok(await pedir('POST', '/api/auth/2fa/toggle', { token: u.token, cuerpo: { enabled: true, method: 'email' } }));
    const l = ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: CLAVE } }));
    comprobar(l.requiresTwoFactor && !l.accessToken, 'no pidio el segundo paso');
    const viejo = (await T.leerCorreo(e, u.email)).texto.match(/\b\d{6}\b/)[0];
    ok(await pedir('POST', '/api/auth/2fa/generate', { cuerpo: { challengeId: l.challengeId } }));
    const nuevo = (await T.leerCorreo(e, u.email)).texto.match(/\b\d{6}\b/)[0];
    if (viejo !== nuevo) ok(await pedir('POST', '/api/auth/2fa/verify', { cuerpo: { challengeId: l.challengeId, code: viejo } }), 400);
    const s = ok(await pedir('POST', '/api/auth/2fa/verify', { cuerpo: { challengeId: l.challengeId, code: nuevo } }));
    ok(await pedir('GET', '/api/orders', { token: s.accessToken }));
    ok(await pedir('POST', '/api/auth/2fa/verify', { cuerpo: { challengeId: l.challengeId, code: nuevo } }), 400);
    return [true, 'el codigo sirve una sola vez'];
  }],
  ['F4', 'Dos pasos con la app: activar, entrar y desactivar', async (e) => {
    const u = await crearUsuario(e);
    const { secret } = ok(await pedir('POST', '/api/auth/totp/setup', { token: u.token }));
    const code = () => T.speakeasy.totp({ secret, encoding: 'base32' });
    ok(await pedir('POST', '/api/auth/totp/enable', { token: u.token, cuerpo: { code: code(), secret } }));
    const l = ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: CLAVE } }));
    comprobar(l.twoFactorMethod === 'totp', 'no pidio la app');
    const s = ok(await pedir('POST', '/api/auth/totp/verify', { cuerpo: { challengeId: l.challengeId, code: code() } }));
    ok(await pedir('POST', '/api/auth/totp/disable', { token: s.accessToken }));
    comprobar(ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: CLAVE } })).accessToken, 'sigue pidiendo dos pasos');
    return [true, 'ok'];
  }],
  ['F5', 'Recuperar la contrasena con el enlace del correo', async (e) => {
    const u = await crearUsuario(e);
    ok(await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: u.email } }));
    const enlace = (await T.leerCorreo(e, u.email)).texto.match(/http\S+/)[0];
    comprobar(enlace.startsWith(`${T.FRONTEND}/reset-password?token=`), 'enlace incorrecto');
    const token = new URL(enlace).searchParams.get('token');
    comprobar(ok(await pedir('POST', '/api/auth/password-reset/verify', { cuerpo: { token } })).email === u.email, 'no reconoce el enlace');
    ok(await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token, newPassword: 'Nueva-Clave-9' } }));
    ok(await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token, newPassword: 'Otra-Clave-9' } }), 400);
    ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: CLAVE } }), 401);
    ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: 'Nueva-Clave-9' } }));
    return [true, 'el enlace sirve una sola vez'];
  }],
  ['F6', 'Google (simulado): cuenta nueva, cuenta existente y cuenta con dos pasos', async (e) => {
    const canjear = async (g) => { const code = new URLSearchParams(new URL(g.final).hash.slice(1)).get('code'); return [code, await pedir('POST', '/api/auth/google/exchange', { cuerpo: { code } })]; };
    const nuevo = await entrarConGoogle({ sub: 'gn', name: 'Nueva Google', email: 'nuevag@prueba.invalid' });
    comprobar(nuevo.visitadas.every((u) => u.startsWith(T.GW)), 'el navegador paso por un puerto interno');
    const [code, r] = await canjear(nuevo); comprobar(ok(r).user.role === 'customer' && r.datos.accessToken, 'sin sesion');
    ok(await pedir('GET', '/api/orders', { token: r.datos.accessToken }));
    ok(await pedir('POST', '/api/auth/google/exchange', { cuerpo: { code } }), 400);
    const u = await crearUsuario(e);
    const [, r2] = await canjear(await entrarConGoogle({ sub: 'ge', name: 'X', email: u.email })); comprobar(ok(r2).user.id === u.id, 'no enlazo la cuenta existente');
    const [, r3] = await canjear(await entrarConGoogle({ sub: 'ge', name: 'X', email: 'cambio@prueba.invalid' })); comprobar(ok(r3).user.id === u.id, 'no reconoce la cuenta por su id de Google');
    const d = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'email' });
    const [, r4] = await canjear(await entrarConGoogle({ sub: 'gd', name: 'D', email: d.email })); comprobar(ok(r4).requiresTwoFactor, 'no pidio dos pasos');
    const c = (await T.leerCorreo(e, d.email)).texto.match(/\b\d{6}\b/)[0];
    ok(await pedir('POST', '/api/auth/2fa/verify', { cuerpo: { challengeId: r4.datos.challengeId, code: c } }));
    return [true, 'el codigo de la URL sirve una sola vez'];
  }],
  ['F7', 'Pedido en efectivo, con extras y con cupon: importes correctos', async (e) => {
    const u = await crearUsuario(e); const p = await crearProducto(e, 10); const c = await crearCupon(e, { value: 20 });
    const x = (await e.pool.query(`INSERT INTO product_extras (product_id,name,price) VALUES ($1,'Queso',1.5) RETURNING *`, [p.id])).rows[0];
    const v = ok(await pedir('POST', '/api/coupons/validate', { token: u.token, cuerpo: { code: c.code, subtotal: 23, items: [] } }));
    const cuerpo = { ...pedidoDe(p, { couponId: c.id, discountAmount: v.discountAmount }), items: [{ product_id: p.id, quantity: 2, extras: [x.id] }] };
    const { order } = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo }), 201);
    // (10 + 1.50) x 2 = 23; -20% = 18.40; impuesto 12% = 2.21; envio 2.50; total 23.11
    comprobar(order.subtotal === 23 && v.discountAmount === 4.6 && order.tax === 2.21 && order.total === 23.11, `importes: ${JSON.stringify(order)}`);
    ok(await pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: order.id, payment_method: 'cash' } }), 201);
    const d = ok(await pedir('GET', `/api/orders/${order.id}`, { token: u.token })).order;
    comprobar(d.items[0].extras[0].name === 'Queso' && !('payment_token' in d), 'detalle incorrecto');
    ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo }), 400);
    const sin = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) }), 201).order;
    comprobar(sin.total === 13.7, `sin cupon: ${sin.total}`);
    ok(await pedir('PATCH', `/api/orders/${sin.id}/cancel`, { token: u.token }));
    return [true, `total con cupon $${order.total}, sin cupon $${sin.total}`];
  }],
  ['F8', 'Pago con tarjeta (simulado) y transferencia con confirmacion', async (e) => {
    const u = await crearUsuario(e); const p = await crearProducto(e, 10);
    const a = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { payment_method: 'card' }) }), 201).order;
    let r; for (let i = 0; i < 10; i++) { r = await pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: a.id, payment_method: 'card' } }); if (r.estado === 201) break; } // la app rechaza el 10% al azar
    ok(r, 201); ok(await pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: a.id, payment_method: 'card' } }), 400);
    const b = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { payment_method: 'transfer' }) }), 201);
    const [orderId, token] = b.confirmationUrl.split('/').slice(-2);
    ok(await pedir('POST', '/api/orders/confirm-payment', { cuerpo: { orderId, token: 'inventado' } }), 404);
    comprobar(ok(await pedir('POST', '/api/orders/confirm-payment', { cuerpo: { orderId, token } })).total === 13.7, 'no confirma');
    return [true, 'no se cobra dos veces'];
  }],
  ['F9', 'Recorrido completo: administrador prepara, repartidor entrega, cliente recibe avisos', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const d = await crearUsuario(e, { role: 'delivery' }); const p = await crearProducto(e);
    const { id } = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) }), 201).order;
    for (const status of ['confirmed', 'preparing', 'ready']) ok(await pedir('PATCH', `/api/admin/orders/${id}/status`, { token: a.token, cuerpo: { status } }));
    comprobar(ok(await pedir('GET', '/api/delivery/available-orders', { token: d.token })).orders.some((o) => o.id === id), 'no aparece para repartir');
    ok(await pedir('POST', `/api/delivery/accept-order/${id}`, { token: d.token }));
    ok(await pedir('PATCH', `/api/delivery/mark-delivering/${id}`, { token: d.token }));
    ok(await pedir('PATCH', `/api/delivery/confirm-delivery/${id}`, { token: d.token }));
    comprobar(ok(await pedir('GET', `/api/orders/${id}`, { token: u.token })).order.status === 'delivered', 'no quedo entregado');
    comprobar(ok(await pedir('GET', '/api/notifications', { token: u.token })).unread_count === 4, 'faltan avisos');
    return [true, 'ok'];
  }],
  ['F10', 'Panel de administrador: usuarios, pedidos con nombre, reportes y menu', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' }); const u = await crearUsuario(e); await crearPedido(e, u);
    comprobar(ok(await pedir('GET', '/api/admin/stats', { token: a.token })).stats.totalUsers > 0, 'sin total de usuarios');
    const o = ok(await pedir('GET', '/api/admin/orders', { token: a.token })).orders.find((x) => x.user_id === u.id);
    comprobar(o.user_email === u.email, 'los pedidos no traen el nombre del cliente');
    comprobar(ok(await pedir('GET', `/api/users/${u.id}`, { token: a.token })).orderStats.totalOrders === 1, 'sin estadisticas del cliente');
    ok(await pedir('GET', '/api/users?search=persona', { token: a.token })); ok(await pedir('GET', '/api/users/stats', { token: a.token }));
    ok(await pedir('GET', '/api/reports/sales?startDate=2020-01-01&endDate=2040-01-01', { token: a.token }));
    const c = ok(await pedir('POST', '/api/menu/admin/categories', { token: a.token, cuerpo: { name: 'C' } }), 201).category;
    const p = ok(await pedir('POST', '/api/menu/admin/products', { token: a.token, cuerpo: { name: 'P', price: 5, category_id: c.id } }), 201).product;
    comprobar(ok(await pedir('GET', '/api/menu/products')).products.some((x) => x.id === p.id), 'el menu publico no lo muestra');
    ok(await pedir('DELETE', `/api/menu/admin/products/${p.id}`, { token: a.token }));
    return [true, 'ok'];
  }],
  ['F11', 'Direcciones, tarjetas, favoritos y cupones disponibles', async (e) => {
    const u = await crearUsuario(e); const p = await crearProducto(e);
    const d = ok(await pedir('POST', '/api/addresses', { token: u.token, cuerpo: { street: 'A', city: 'B' } }), 201).address;
    ok(await pedir('PATCH', `/api/addresses/${d.id}/default`, { token: u.token })); ok(await pedir('DELETE', `/api/addresses/${d.id}`, { token: u.token }));
    const t = ok(await pedir('POST', '/api/cards', { token: u.token, cuerpo: { card_type: 'visa', last_four_digits: '4242', cardholder_name: 'N', expiry_month: 1, expiry_year: 2040 } }), 201).card;
    ok(await pedir('DELETE', `/api/cards/${t.id}`, { token: u.token }));
    ok(await pedir('POST', `/api/favorites/${p.id}`, { token: u.token }), 201); comprobar(ok(await pedir('GET', '/api/favorites', { token: u.token })).favorites.length === 1, 'sin favorito');
    ok(await pedir('GET', '/api/coupons/available', { token: u.token }));
    return [true, 'ok'];
  }],
];

module.exports = { permisos, flujos };
