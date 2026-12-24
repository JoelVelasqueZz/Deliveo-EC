// Cada ataque devuelve [logrado, detalle]. "logrado" es true si el atacante consigue lo que busca.
// Los mismos ataques se ejecutan contra el codigo antiguo y el nuevo.
const http = require('http');
const os = require('os');
const T = require('./entorno');
const { pedir, crearUsuario, crearProducto, crearPedido, crearPago, crearCupon, pedidoDe, PUERTOS, CLAVE } = T;

const directo = (servicio, ruta) => `http://127.0.0.1:${PUERTOS[servicio]}${ruta}`;
const fila = async (e, tabla, id) => (await e.pool.query(`SELECT * FROM ${tabla} WHERE id=$1`, [id])).rows[0];

// Recorre el inicio con Google como lo haria un navegador. Devuelve la URL final del frontend.
async function entrarConGoogle(perfil, { sinState = false } = {}) {
  T.google.perfil = { email_verified: true, ...perfil };
  const visitadas = [];
  const galletas = {};
  const cab = () => (Object.keys(galletas).length ? { Cookie: Object.entries(galletas).map(([k, v]) => `${k}=${v}`).join('; ') } : {});
  const guardar = (r) => r.cabeceras.getSetCookie().forEach((c) => { const [k, v] = c.split(';')[0].split('='); galletas[k] = v; });
  let destino = `${T.GW}/api/auth/google`;
  while (!destino.includes('/auth?')) {
    visitadas.push(destino);
    const r = await pedir('GET', destino, { cabeceras: cab() });
    guardar(r);
    destino = r.cabeceras.get('location');
    if (!destino) throw new Error('Google no redirige: ' + r.estado + r.texto);
  }
  const state = new URL(destino).searchParams.get('state');
  if (sinState) Object.keys(galletas).forEach((k) => delete galletas[k]);
  const r = await pedir('GET', `${T.GW}/api/auth/google/callback?code=abc${state ? `&state=${encodeURIComponent(state)}` : ''}`, { cabeceras: cab() });
  return { final: r.cabeceras.get('location') || '', visitadas, state };
}

const ataques = [
  // ---------- 1. Identidad en el gateway ----------
  ['1a', 'Ver pedidos ajenos inventando la cabecera x-user-id (sin token)', async (e) => {
    const v = await crearUsuario(e); await crearPedido(e, v);
    const r = await pedir('GET', '/api/orders', { cabeceras: { 'x-user-id': v.id, 'x-user-role': 'customer' } });
    return [r.texto.includes('Calle Secreta'), `HTTP ${r.estado}`];
  }],
  ['1b', 'Entrar como administrador inventando x-user-role (sin token)', async (e) => {
    const v = await crearUsuario(e);
    const r = await pedir('GET', '/api/admin/orders', { cabeceras: { 'x-user-id': v.id, 'x-user-role': 'admin' } });
    return [r.estado === 200, `HTTP ${r.estado}`];
  }],
  ['1c', 'Lo mismo, saltandose el gateway y hablando directo con pedidos y pagos', async (e) => {
    const v = await crearUsuario(e);
    const h = { 'x-user-id': v.id, 'x-user-role': 'admin' };
    const a = await pedir('GET', directo('order-service', '/api/admin/orders'), { cabeceras: h });
    const b = await pedir('GET', directo('payment-service', '/api/payments/user'), { cabeceras: h });
    return [a.estado === 200 || b.estado === 200, `pedidos HTTP ${a.estado}, pagos HTTP ${b.estado}`];
  }],
  ['1d', 'Un cliente con sesion valida se sube a administrador con la cabecera', async (e) => {
    const v = await crearUsuario(e);
    const r = await pedir('GET', '/api/admin/orders', { token: v.token, cabeceras: { 'x-user-role': 'admin' } });
    return [r.estado === 200, `HTTP ${r.estado}`];
  }],

  // ---------- 2. Recuperar contrasena ----------
  ['2a', 'Robar una cuenta: pedir recuperacion y usar el token de la respuesta', async (e) => {
    const v = await crearUsuario(e);
    const r = await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: v.email } });
    if (!r.datos.token) return [false, `HTTP ${r.estado}, la respuesta no trae token`];
    const c = await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token: r.datos.token, newPassword: 'robada123' } });
    return [c.estado === 200, `contrasena cambiada: HTTP ${c.estado}`];
  }],
  ['2b', 'Averiguar si un correo esta registrado por la respuesta', async (e) => {
    const v = await crearUsuario(e);
    const a = await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: v.email } });
    const b = await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: 'nadie@prueba.invalid' } });
    return [a.texto !== b.texto || a.estado !== b.estado, a.texto === b.texto ? 'respuestas identicas' : 'respuestas distintas'];
  }],
  ['2c', 'Leer en la base un token de recuperacion utilizable', async (e) => {
    const v = await crearUsuario(e);
    await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: v.email } });
    await T.pausa(300);
    const t = (await e.pool.query('SELECT token FROM password_reset_tokens WHERE user_id=$1', [v.id])).rows[0].token;
    const r = await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token: t, newPassword: 'robada123' } });
    return [r.estado === 200, `HTTP ${r.estado}`];
  }],
  ['2d', 'El ladron conserva su sesion despues de que la victima cambia la contrasena', async (e) => {
    const v = await crearUsuario(e);
    const l = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    const p = await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: v.email } });
    const token = p.datos.token || (await T.leerCorreo(e, v.email)).texto.match(/token=([0-9a-f]+)/)[1];
    const c = await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token, newPassword: 'Nueva-Clave-9' } });
    if (c.estado !== 200) throw new Error('la recuperacion legitima no funciono: ' + c.texto);
    const r = await pedir('POST', '/api/auth/refresh-token', { cuerpo: { refreshToken: l.datos.refreshToken } });
    return [r.estado === 200, `renovar la sesion antigua: HTTP ${r.estado}`];
  }],

  // ---------- 3. Verificacion en dos pasos ----------
  ['3a', 'Con la contrasena robada, sacar el codigo de dos pasos de la respuesta y entrar', async (e) => {
    const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'email' });
    const l = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    const g = await pedir('POST', '/api/auth/2fa/generate', { cuerpo: { user_id: v.id, email: v.email, challengeId: l.datos.challengeId } });
    const code = g.datos.code || l.datos.code;
    if (!code) return [false, `HTTP ${g.estado}, la respuesta no trae codigo`];
    await pedir('POST', '/api/auth/2fa/verify', { cuerpo: { user_id: v.id, code } });
    const r = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    return [!!r.datos.accessToken, 'sesion iniciada sin ver el correo'];
  }],
  ['3b', 'Saltarse los dos pasos pidiendo el codigo dos veces, sin conocerlo', async (e) => {
    const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'email' });
    const l = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    for (let i = 0; i < 2; i++) await pedir('POST', '/api/auth/2fa/generate', { cuerpo: { user_id: v.id, email: v.email, challengeId: l.datos.challengeId } });
    const r = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    return [!!r.datos.accessToken, r.datos.accessToken ? 'sesion iniciada' : 'sigue pidiendo el segundo paso'];
  }],
  ['3c', 'Probar codigos sin limite en la app de autenticacion', async (e) => {
    const secreto = T.speakeasy.generateSecret({ length: 20 }).base32;
    const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'totp', totp_secret: secreto });
    const l = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    const probar = (code) => pedir('POST', '/api/auth/totp/verify', { cuerpo: { user_id: v.id, challengeId: l.datos.challengeId, code } });
    const bueno = () => T.speakeasy.totp({ secret: secreto, encoding: 'base32' });
    for (let i = 0; i < 15; i++) await probar(bueno() === '000000' ? '111111' : '000000');
    const r = await probar(bueno());
    return [r.estado === 200, `intento 16 (correcto) tras 15 fallos: HTTP ${r.estado}`];
  }],
  ['3d', 'Reutilizar un codigo de la app que ya se uso', async (e) => {
    const secreto = T.speakeasy.generateSecret({ length: 20 }).base32;
    const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'totp', totp_secret: secreto });
    const code = T.speakeasy.totp({ secret: secreto, encoding: 'base32' });
    const usar = async () => {
      const l = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
      return pedir('POST', '/api/auth/totp/verify', { cuerpo: { user_id: v.id, challengeId: l.datos.challengeId, code } });
    };
    const a = await usar();
    if (a.estado !== 200) throw new Error('el primer uso legitimo no funciono: ' + a.texto);
    const b = await usar();
    return [b.estado === 200, `segundo uso: HTTP ${b.estado}`];
  }],

  // ---------- 4. Rutas de auth-service sin autenticacion ----------
  ['4a', 'Listar todos los usuarios sin iniciar sesion', async (e) => {
    const v = await crearUsuario(e);
    const r = await pedir('GET', directo('auth-service', '/api/auth/admin/users'));
    return [r.texto.includes(v.email), `HTTP ${r.estado}`];
  }],
  ['4b', 'Contar los usuarios sin iniciar sesion', async () => {
    const r = await pedir('GET', directo('auth-service', '/api/auth/admin/users-count'));
    return [r.estado === 200, `HTTP ${r.estado}`];
  }],
  ['4c', 'Ver los datos de un usuario por su id sin iniciar sesion', async (e) => {
    const v = await crearUsuario(e);
    const r = await pedir('GET', directo('auth-service', `/api/auth/users/${v.id}`));
    return [r.texto.includes(v.email), `HTTP ${r.estado}`];
  }],

  // ---------- 5. Google ----------
  ['5a', 'Los tokens de sesion viajan en la URL al entrar con Google', async (e) => {
    const g = await entrarConGoogle({ sub: 'g-5a', name: 'G', email: 'g5a@prueba.invalid' });
    if (!g.final.startsWith(T.FRONTEND)) throw new Error('Google no volvio al frontend: ' + g.final);
    return [/token=eyJ|refreshToken=/.test(g.final), g.final.replace(/=[^&]{12,}/g, '=...')];
  }],
  ['5b', 'Google se salta la verificacion en dos pasos', async (e) => {
    const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'email' });
    const g = await entrarConGoogle({ sub: 'g-5b', name: 'G', email: v.email });
    if (/[?&]token=eyJ/.test(g.final)) return [true, 'sesion completa sin segundo paso'];
    const code = new URL(g.final).hash.match(/code=([^&]+)/)?.[1];
    const x = await pedir('POST', '/api/auth/google/exchange', { cuerpo: { code } });
    return [!!x.datos.accessToken, x.datos.requiresTwoFactor ? 'pide el segundo paso' : `HTTP ${x.estado}`];
  }],
  ['5c', 'Una cuenta desactivada entra con Google', async (e) => {
    const v = await crearUsuario(e, { is_active: false });
    const g = await entrarConGoogle({ sub: 'g-5c', name: 'G', email: v.email });
    return [!g.final.includes('/login?error='), g.final.split('?')[0].replace(/#.*/, '')];
  }],
  ['5d', 'Meter a la victima en la cuenta del atacante (callback sin comprobar el origen)', async (e) => {
    const g = await entrarConGoogle({ sub: 'g-5d', name: 'G', email: 'g5d@prueba.invalid' }, { sinState: true });
    return [!g.final.includes('/login?error='), g.state ? 'el inicio lleva state' : 'el inicio no lleva state'];
  }],
  ['5e', 'Entrar con un correo que Google no ha verificado', async (e) => {
    const v = await crearUsuario(e);
    const g = await entrarConGoogle({ sub: 'g-5e', name: 'G', email: v.email, email_verified: false });
    return [!g.final.includes('/login?error='), g.final.split('?')[0].replace(/#.*/, '')];
  }],

  // ---------- 6. Pedidos ----------
  ['6a', 'Poner el descuento que uno quiera, sin cupon', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e, 10);
    const r = await pedir('POST', '/api/orders', { token: v.token, cuerpo: pedidoDe(p, { discountAmount: 9.99 }) });
    if (r.estado !== 201) return [false, `HTTP ${r.estado}`];
    return [Number(r.datos.order.total) < 13, `producto de $10, total cobrado $${r.datos.order.total}`];
  }],
  ['6b', 'Descuento mayor que la compra: total negativo', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e, 10);
    const r = await pedir('POST', '/api/orders', { token: v.token, cuerpo: pedidoDe(p, { discountAmount: 500 }) });
    if (r.estado !== 201) return [false, `HTTP ${r.estado}`];
    return [Number(r.datos.order.total) < 0, `total $${r.datos.order.total}`];
  }],
  ['6c', 'Usar un cupon valido pero inflando su descuento', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e, 10); const c = await crearCupon(e, { value: 20 });
    const r = await pedir('POST', '/api/orders', { token: v.token, cuerpo: pedidoDe(p, { couponId: c.id, discountAmount: 9 }) });
    if (r.estado !== 201) return [false, `HTTP ${r.estado}`];
    const d = Number((await fila(e, 'orders', r.datos.order.id)).discount_amount);
    return [d > 2, `cupon del 20% sobre $10, descuento aplicado $${d}`];
  }],
  ['6d', 'Usar un cupon caducado', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e, 10); const c = await crearCupon(e, { valid_until: new Date(Date.now() - 864e5) });
    const r = await pedir('POST', '/api/orders', { token: v.token, cuerpo: pedidoDe(p, { couponId: c.id, discountAmount: 2 }) });
    return [r.estado === 201, `HTTP ${r.estado}`];
  }],
  ['6e', 'Usar muchas veces un cupon de un solo uso (10 pedidos a la vez)', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e, 10); const c = await crearCupon(e);
    const rs = await Promise.all(Array.from({ length: 10 }, () => pedir('POST', '/api/orders', { token: v.token, cuerpo: pedidoDe(p, { couponId: c.id, discountAmount: 2 }) })));
    const n = rs.filter((r) => r.estado === 201).length;
    if (n === 0) throw new Error('ningun pedido con el cupon funciono: ' + rs[0].texto);
    return [n > 1, `${n} pedidos con descuento`];
  }],
  ['6f', 'Pedir una cantidad negativa', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e, 10);
    const r = await pedir('POST', '/api/orders', { token: v.token, cuerpo: { ...pedidoDe(p), items: [{ product_id: p.id, quantity: -5 }] } });
    return [r.estado === 201, `HTTP ${r.estado} ${r.datos.error || ''}`];
  }],
  ['6g', 'Pedir una fraccion (0.6 de producto) o cantidades absurdas', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e, 10);
    const f = (q) => pedir('POST', '/api/orders', { token: v.token, cuerpo: { ...pedidoDe(p), items: [{ product_id: p.id, quantity: q }] } });
    const a = await f(0.6), b = await f(100000), c = await f('3');
    return [[a, b].some((r) => r.estado === 201), `0.6: HTTP ${a.estado}; 100000: HTTP ${b.estado}; "3" como texto: HTTP ${c.estado}`];
  }],
  ['6h', 'Hacer que un error muestre detalles internos de la base', async (e) => {
    const v = await crearUsuario(e); const p = await crearProducto(e);
    const f = (cuerpo) => pedir('POST', '/api/orders', { token: v.token, cuerpo });
    const a = await f({ ...pedidoDe(p), items: [{ product_id: 'x', quantity: 1 }] });
    const b = await f({ ...pedidoDe(p), items: [{ product_id: p.id, quantity: -1 }] });
    const t = a.texto + b.texto;
    return [/syntax|sintaxis|violates|viola |constraint|restricci|invalid input/i.test(t), t.slice(0, 150)];
  }],

  // ---------- 7. Secretos en el codigo ----------
  ['7a', 'Fabricar una sesion de administrador con el secreto publicado en GitHub', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' });
    const falso = T.jwt.sign({ userId: a.id, email: a.email, role: 'admin' }, T.SECRETO_PUBLICADO);
    const r = await pedir('GET', '/api/users', { token: falso });
    return [r.estado === 200, `HTTP ${r.estado}`];
  }],
  ['7b', 'Un servicio arranca sin secreto propio y usa uno conocido', async (e) => {
    // Se arranca cada servicio sin JWT_SECRET y con el publicado, en puertos aparte.
    const probar = async (s, puerto, secreto) => {
      const env = { ...e.env }; delete env.JWT_SECRET; if (secreto) env.JWT_SECRET = secreto;
      const p = T.lanzar(e.backend, s, env, [], puerto);
      let vivo = false;
      for (let i = 0; i < 12 && !vivo && p.exitCode === null; i++) { await T.pausa(250); vivo = await T.abierto(puerto); }
      p.kill();
      return vivo ? `${s}${secreto ? ' (con el publicado)' : ''}` : null;
    };
    const arrancan = (await Promise.all(Object.entries(PUERTOS).flatMap(([s, p]) => [probar(s, p + 50), probar(s, p + 60, T.SECRETO_PUBLICADO)]))).filter(Boolean);
    return [arrancan.length > 0, arrancan.length ? `arrancan: ${arrancan.join(', ')}` : 'ninguno arranca'];
  }],

  // ---------- 8. Permisos ----------
  ['8a', 'Un cliente cambia el estado de un pedido ajeno', async (e) => {
    const v = await crearUsuario(e); const x = await crearUsuario(e); const o = await crearPedido(e, v);
    const r = await pedir('PATCH', `/api/orders/${o.id}/status`, { token: x.token, cuerpo: { status: 'delivered' } });
    return [(await fila(e, 'orders', o.id)).status !== 'pending', `HTTP ${r.estado}`];
  }],
  ['8b', 'Un cliente se reembolsa un pago', async (e) => {
    const x = await crearUsuario(e); const o = await crearPedido(e, x); const p = await crearPago(e, o);
    const r = await pedir('POST', `/api/payments/${p.id}/refund`, { token: x.token });
    return [(await fila(e, 'payments', p.id)).status === 'refunded', `HTTP ${r.estado}`];
  }],
  ['8c', 'Marcar un pago como completado desde el webhook, sin identificarse', async (e) => {
    const x = await crearUsuario(e); const o = await crearPedido(e, x); const p = await crearPago(e, o, { status: 'pending' });
    const r = await pedir('POST', '/api/payments/webhook', { cuerpo: { transaction_id: p.transaction_id, status: 'completed', order_id: o.id } });
    return [(await fila(e, 'payments', p.id)).status === 'completed', `HTTP ${r.estado}`];
  }],
  ['8d', 'Ver cuanto gasta otra persona, sin iniciar sesion', async (e) => {
    const v = await crearUsuario(e); await crearPedido(e, v);
    const r = await pedir('GET', `/api/orders/user/${v.id}/stats`);
    return [r.estado === 200, `HTTP ${r.estado}`];
  }],
  ['8e', 'Agotar un cupon registrando usos inventados', async (e) => {
    const x = await crearUsuario(e); const c = await crearCupon(e);
    const r = await pedir('POST', '/api/coupons/use', { token: x.token, cuerpo: { couponId: c.id, orderId: null, discountAmount: 1 } });
    return [(await fila(e, 'coupons', c.id)).current_uses > 0, `HTTP ${r.estado}`];
  }],
  ['8f', 'Una cuenta desactivada sigue usando su sesion', async (e) => {
    const x = await crearUsuario(e, { is_active: false });
    const a = await pedir('GET', '/api/orders', { token: x.token });
    const b = await pedir('GET', '/api/payments/user', { token: x.token });
    return [a.estado === 200 || b.estado === 200, `pedidos HTTP ${a.estado}, pagos HTTP ${b.estado}`];
  }],
  ['8g', 'Un administrador degradado conserva el poder con su token antiguo', async (e) => {
    const x = await crearUsuario(e, { role: 'admin' });
    await e.pool.query(`UPDATE users SET role='customer' WHERE id=$1`, [x.id]);
    const rutas = ['/api/admin/orders', '/api/users', '/api/menu/admin/products', '/api/reports/categories'];
    const rs = await Promise.all(rutas.map((r) => pedir('GET', r, { token: x.token })));
    return [rs.some((r) => r.estado === 200), rs.map((r) => r.estado).join(', ')];
  }],
  ['8h', 'Reactivar un pedido cancelado o ya entregado pagandolo', async (e) => {
    const x = await crearUsuario(e); let logrado = false; const d = [];
    for (const status of ['cancelled', 'delivered']) {
      const o = await crearPedido(e, x, { status, payment_method: 'card' });
      let r; for (let i = 0; i < 6; i++) { r = await pedir('POST', '/api/payments', { token: x.token, cuerpo: { order_id: o.id, payment_method: 'card' } }); if (r.estado === 201) break; }
      const s = (await fila(e, 'orders', o.id)).status; d.push(`${status} -> ${s}`); if (s !== status) logrado = true;
    }
    return [logrado, d.join('; ')];
  }],
  ['8i', 'Pagar dos veces el mismo pedido con peticiones simultaneas', async (e) => {
    const x = await crearUsuario(e); let max = 0;
    for (let k = 0; k < 4; k++) {
      const o = await crearPedido(e, x, { payment_method: 'card' });
      await Promise.all(Array.from({ length: 6 }, () => pedir('POST', '/api/payments', { token: x.token, cuerpo: { order_id: o.id, payment_method: 'card' } })));
      const n = Number((await e.pool.query(`SELECT count(*) FROM payments WHERE order_id=$1 AND status='completed'`, [o.id])).rows[0].count);
      max = Math.max(max, n);
    }
    return [max > 1, `hasta ${max} pago(s) completado(s) por pedido`];
  }],
  ['8j', 'Dos repartidores se quedan con el mismo pedido', async (e) => {
    const v = await crearUsuario(e); const d1 = await crearUsuario(e, { role: 'delivery' }); const d2 = await crearUsuario(e, { role: 'delivery' });
    let dobles = 0;
    for (let i = 0; i < 25; i++) {
      const o = await crearPedido(e, v, { status: 'ready' });
      const rs = await Promise.all([d1, d2].map((d) => pedir('POST', `/api/delivery/accept-order/${o.id}`, { token: d.token })));
      if (rs.filter((r) => r.estado === 200).length > 1) dobles++;
    }
    return [dobles > 0, `${dobles} de 25 pedidos aceptados por los dos`];
  }],
  ['8k', 'Un repartidor obtiene el codigo que confirma el pago del cliente', async (e) => {
    const v = await crearUsuario(e); const d = await crearUsuario(e, { role: 'delivery' });
    await crearPedido(e, v, { status: 'ready', payment_method: 'transfer', payment_token: 'secreto-del-pago', delivery_person_id: d.id });
    const r = await pedir('GET', '/api/delivery/my-deliveries', { token: d.token });
    return [r.texto.includes('secreto-del-pago'), `HTTP ${r.estado}`];
  }],
  ['8l', 'Guardar los datos completos de una tarjeta en la base', async (e) => {
    const x = await crearUsuario(e); const o = await crearPedido(e, x, { payment_method: 'card' });
    await pedir('POST', '/api/payments', { token: x.token, cuerpo: { order_id: o.id, payment_method: 'card', payment_data: { number: '4242424242424242', cvv: '123' } } });
    const n = (await e.pool.query(`SELECT count(*) FROM payments WHERE order_id=$1 AND payment_data::text LIKE '%4242424242424242%'`, [o.id])).rows[0].count;
    return [Number(n) > 0, `${n} registro(s) con el numero de tarjeta`];
  }],

  // ---------- 9. Red, registros y fuerza bruta ----------
  ['9a', 'Llegar a los servicios internos desde otro equipo de la red', async () => {
    const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);
    if (!ips.length) throw new Error('no hay otra interfaz de red para probar');
    const abiertos = [];
    await Promise.all(Object.entries(PUERTOS).map(async ([s, p]) => { if ((await Promise.all(ips.map((ip) => T.abierto(p, ip)))).some(Boolean)) abiertos.push(s); }));
    return [abiertos.length > 0, abiertos.length ? `accesibles: ${abiertos.join(', ')}` : 'ninguno responde fuera de 127.0.0.1'];
  }],
  ['9b', 'Una web cualquiera llama a los servicios internos desde el navegador (CORS)', async () => {
    const ab = [];
    for (const s of Object.keys(PUERTOS)) {
      const r = await pedir('GET', directo(s, '/health'), { cabeceras: { Origin: 'https://sitio-malicioso.example' } });
      if (['*', 'https://sitio-malicioso.example'].includes(r.cabeceras.get('access-control-allow-origin'))) ab.push(s);
    }
    return [ab.length > 0, ab.length ? `lo permiten: ${ab.join(', ')}` : 'ninguno lo permite'];
  }],
  ['9c', 'Encontrar contrasenas, codigos o datos personales en los registros', async (e) => {
    e.registro.length = 0;
    const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'email' }); const p = await crearProducto(e);
    const secretoTotp = await (async () => (await pedir('POST', '/api/auth/totp/setup', { token: v.token })).datos.secret)();
    const l = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    const g = await pedir('POST', '/api/auth/2fa/generate', { cuerpo: { user_id: v.id, email: v.email, challengeId: l.datos.challengeId } });
    const code = g.datos.code || (await T.leerCorreo(e, v.email))?.texto.match(/\b\d{6}\b/)[0];
    await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: v.email } });
    await pedir('GET', '/api/auth/password-reset/verify/' + 'ab'.repeat(32));
    const o = await pedir('POST', '/api/orders', { token: v.token, cuerpo: { ...pedidoDe(p), payment_method: 'transfer', delivery_address: { street: 'Domicilio Privado 77', city: 'Ciudad' } } });
    const tokenPago = o.datos.confirmationUrl.split('/').pop();
    const a = await crearUsuario(e, { role: 'admin' });
    await pedir('PATCH', `/api/admin/orders/${o.datos.order.id}/status`, { token: a.token, cuerpo: { status: 'preparing' } });
    await T.pausa(400);
    const log = e.registro.join('');
    const busca = { contrasena: CLAVE, 'codigo de dos pasos': code, 'secreto de la app': secretoTotp, 'token de recuperacion': 'ab'.repeat(32), direccion: 'Domicilio Privado', 'token de pago': tokenPago, correo: v.email };
    const vistos = Object.entries(busca).filter(([, x]) => log.includes(x)).map(([k]) => k);
    return [vistos.length > 0, vistos.length ? `aparecen: ${vistos.join(', ')}` : 'no aparece ninguno'];
  }],
  ['9d', 'Probar contrasenas sin limite', async (e) => {
    const v = await crearUsuario(e); let ultimo;
    for (let i = 0; i < 25; i++) ultimo = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: 'mala' + i } });
    return [ultimo.estado === 401, `intento 25: HTTP ${ultimo.estado}`];
  }],
];

module.exports = { ataques, entrarConGoogle };
