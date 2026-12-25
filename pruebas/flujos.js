// permisos: cada ruta rechaza a quien no debe entrar. flujos: lo normal sigue funcionando.
// Cada prueba devuelve [funciona, detalle].
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const T = require('./entorno');
const { entrarConGoogle, retoDe } = require('./ataques');
const { pedir, crearUsuario, crearProducto, crearPedido, crearPago, crearCupon, pedidoDe, PUERTOS, CLAVE } = T;

const ID = '00000000-0000-4000-8000-000000000000';
const comprobar = (condicion, mensaje) => { if (!condicion) throw new Error(mensaje); };
const ok = (r, estado = 200) => { comprobar(r.estado === estado, `se esperaba HTTP ${estado} y llego ${r.estado}: ${r.texto.slice(0, 200)}`); return r.datos; };

// Lee las rutas del propio codigo, para que una ruta nueva sin proteger haga fallar la prueba.
function todasLasRutas(backend) {
  const rutas = [];
  for (const servicio of Object.keys(PUERTOS).filter((s) => s !== 'ms0-api-gateway')) {
    const src = path.join(backend, servicio, 'src');
    const index = fs.readFileSync(path.join(src, 'index.js'), 'utf8');
    for (const [, prefijo, variable] of index.matchAll(/app\.use\('(\/api[^']*)', (\w+)\)/g)) {
      const archivo = index.match(new RegExp(`const ${variable} = require\\('\\./rutas/([\\w-]+)'\\)`))[1];
      const codigo = fs.readFileSync(path.join(src, 'rutas', `${archivo}.js`), 'utf8');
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
  /^GET \/api\/menu\/(categories|products|restaurants)/, /^GET \/api\/reviews$/, /^POST \/api\/payments\/webhook$/,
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
  ['P2', 'Las rutas de administrador rechazan a clientes, repartidores y restaurantes', async (e) => {
    const rutas = todasLasRutas(e.backend).filter(soloAdmin);
    const c = await crearUsuario(e); const d = await crearUsuario(e, { role: 'delivery' }); const { cuenta: l } = await T.crearLocal(e); const malas = [];
    for (const r of rutas) for (const u of [c, d, l]) {
      const x = await pedir(r.metodo, `http://127.0.0.1:${PUERTOS[r.servicio]}${r.ruta}`, { token: u.token, ...cuerpoDe(r) });
      if (x.estado !== 403) malas.push(`${u.role} ${r.metodo} ${r.ruta} (${x.estado})`);
    }
    return [malas.length === 0 && rutas.length > 20, malas.length ? malas.join('; ') : `${rutas.length} rutas`];
  }],
  ['P3', 'Las rutas de reparto rechazan a clientes, administradores y restaurantes', async (e) => {
    const rutas = todasLasRutas(e.backend).filter(soloReparto);
    const c = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const { cuenta: l } = await T.crearLocal(e); const malas = [];
    for (const r of rutas) for (const u of [c, a, l]) {
      const x = await pedir(r.metodo, r.ruta, { token: u.token, ...cuerpoDe(r) });
      if (x.estado !== 403) malas.push(`${u.role} ${r.metodo} ${r.ruta} (${x.estado})`);
    }
    return [malas.length === 0 && rutas.length === 8, malas.length ? malas.join('; ') : `${rutas.length} rutas`];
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
  ['P8', 'Un identificador inventado nunca provoca un error interno, en ninguna ruta ni con ningun rol', async (e) => {
    const rutas = todasLasRutas(e.backend).filter((r) => r.ruta.includes(ID));
    const cuentas = [await crearUsuario(e), await crearUsuario(e, { role: 'delivery' }), (await T.crearLocal(e)).cuenta, await crearUsuario(e, { role: 'admin' })];
    const malas = new Set();
    for (const r of rutas) for (const id of ['no-es-un-id', `${ID}0`, '%00']) await Promise.all(cuentas.map(async (u) => {
      const x = await pedir(r.metodo, `http://127.0.0.1:${PUERTOS[r.servicio]}${r.ruta.replaceAll(ID, id)}`, { token: u.token, ...cuerpoDe(r) });
      if (x.estado >= 500 || x.estado < 400) malas.add(`${r.metodo} ${r.ruta.replaceAll(ID, ':id')} con ${id} (${u.role} ${x.estado})`);
    }));
    return [malas.size === 0 && rutas.length > 30, malas.size ? `${malas.size}: ${[...malas].join('; ')}` : `${rutas.length} rutas`];
  }],
  ['P9', 'Paginas, limites, fechas y textos imposibles nunca provocan un error interno', async (e) => {
    const local = (await T.crearLocal(e)).cuenta; const admin = await crearUsuario(e, { role: 'admin' }); const malas = [];
    const listas = [[admin, '/api/notifications'], [admin, '/api/admin/orders'], [admin, '/api/users'], [admin, '/api/admin/settlements'], [admin, '/api/admin/issues'],
      [local, '/api/restaurant/orders?group=history&'], [local, '/api/restaurant/reviews'], [local, '/api/restaurant/settlements']];
    const raros = ['abc', '-1', '0', '1.5', '9'.repeat(25)].flatMap((v) => ['limit', 'page', 'offset'].map((p) => `${p}=${v}`)).concat('dateFrom=ayer', 'dateFrom=0000-01-01', 'search=%00', 'status=%00', 'search[a]=1', 'search=a&search=b');
    for (const [u, lista] of listas) for (const raro of raros) {
      const x = await pedir('GET', `${lista}${lista.includes('?') ? '' : '?'}${raro}`, { token: u.token });
      if (x.estado >= 500 || x.estado === 404) malas.push(`${lista} ${raro.slice(0, 30)} (${x.estado})`);
    }
    for (const [ruta, lista] of [['/api/users', 'users'], ['/api/admin/orders', 'orders']]) for (const signo of ['%25', '_']) {
      const x = ok(await pedir('GET', `${ruta}?search=${signo}`, { token: admin.token }));
      if (x[lista].some((u) => !`${u.name ?? u.user_name} ${u.email ?? u.user_email}`.includes(decodeURIComponent(signo)))) malas.push(`${ruta} trata ${signo} como comodin`);
    }
    const nulo = await pedir('POST', '/api/auth/login', { cuerpo: { email: 'a\u0000@prueba.invalid', password: CLAVE } });
    if (nulo.estado !== 400) malas.push(`caracter nulo en el cuerpo (${nulo.estado})`);
    return [malas.length === 0, malas.length ? `${malas.length}: ${malas.join('; ')}` : `${listas.length} listas con ${raros.length} valores`];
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
    const { permiso } = ok(await pedir('POST', '/api/auth/2fa/confirm', { token: s.accessToken, cuerpo: { password: CLAVE } }));
    ok(await pedir('POST', '/api/auth/totp/disable', { token: s.accessToken, cuerpo: { permiso } }));
    comprobar(ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: u.email, password: CLAVE } })).accessToken, 'sigue pidiendo dos pasos');
    return [true, 'ok'];
  }],
  ['F18', 'Quitar o cambiar los dos pasos confirmando con contrasena, o con un codigo si la cuenta entra con Google', async (e) => {
    const confirmar = (u, cuerpo) => pedir('POST', '/api/auth/2fa/confirm', { token: u.token, cuerpo });
    const pedirCodigo = (u) => pedir('POST', '/api/auth/2fa/confirm/code', { token: u.token, cuerpo: {} });
    const quitar = (u, permiso) => pedir('POST', '/api/auth/2fa/toggle', { token: u.token, cuerpo: { enabled: false, permiso } });
    const estado = async (u) => ok(await pedir('GET', '/api/auth/2fa/status', { token: u.token }));
    const deCorreo = { two_factor_enabled: true, two_factor_method: 'email' };

    // Con contrasena
    const a = await crearUsuario(e, deCorreo);
    ok(await quitar(a), 403); ok(await confirmar(a, { password: 'mala' }), 400); ok(await confirmar(a, {}), 400);
    ok(await pedirCodigo(a), 400); comprobar((await estado(a)).codigoDisponible === false, 'ofrece el codigo a quien no usa Google');
    const { permiso } = ok(await confirmar(a, { password: CLAVE }));
    ok(await quitar(a, permiso)); comprobar((await estado(a)).enabled === false, 'no se desactivo');
    ok(await pedir('POST', '/api/auth/2fa/toggle', { token: a.token, cuerpo: { enabled: true } })); // activar no pide nada
    ok(await quitar(a, permiso), 403); // el permiso sirve una vez

    // Cambiar de correo a la app: un codigo equivocado de la app no gasta el permiso
    const { secret } = ok(await pedir('POST', '/api/auth/totp/setup', { token: a.token })); const code = T.speakeasy.totp({ secret, encoding: 'base32' });
    const p2 = ok(await confirmar(a, { password: CLAVE })).permiso;
    ok(await pedir('POST', '/api/auth/totp/enable', { token: a.token, cuerpo: { secret, code: code === '000000' ? '111111' : '000000', permiso: p2 } }), 400);
    ok(await pedir('POST', '/api/auth/totp/enable', { token: a.token, cuerpo: { secret, code, permiso: p2 } })); comprobar((await estado(a)).method === 'totp', 'no cambio a la app');

    // Cuenta creada con Google, sin contrasena conocida: codigo por correo
    const g = await entrarConGoogle({ sub: 'gf18', name: 'Solo Google', email: 'sologoogle@prueba.invalid' });
    const s = ok(await pedir('POST', '/api/auth/google/exchange', { cuerpo: { code: new URLSearchParams(new URL(g.final).hash.slice(1)).get('code') } })); const b = { token: s.accessToken };
    ok(await pedir('POST', '/api/auth/2fa/toggle', { token: b.token, cuerpo: { enabled: true } })); comprobar((await estado(b)).codigoDisponible, 'no ofrece el codigo');
    const c = ok(await pedirCodigo(b)); comprobar(c.method === 'email' && !/\d{6}/.test(c.code || ''), 'metodo incorrecto');
    const correo = (await T.leerCorreo(e, 'sologoogle@prueba.invalid')).texto; const cod = correo.match(/\b\d{6}\b/)[0]; comprobar(!/iniciar sesi/.test(correo), 'el correo dice que es para iniciar sesion');
    ok(await pedir('POST', '/api/auth/2fa/verify', { cuerpo: { challengeId: c.challengeId, code: cod } }), 400); // no abre sesiones
    ok(await confirmar(a, { challengeId: c.challengeId, code: cod }), 400); // ni sirve a otra persona
    ok(await quitar(b, ok(await confirmar(b, { challengeId: c.challengeId, code: cod })).permiso)); comprobar((await estado(b)).enabled === false, 'no se desactivo con el codigo');

    // Google con la app: el codigo sale de la app
    const secreto = T.speakeasy.generateSecret({ length: 20 }).base32;
    const d = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'totp', totp_secret: secreto, google_id: 'g-f18' });
    const cd = ok(await pedirCodigo(d)); comprobar(cd.method === 'totp', 'no pide la app');
    const pd = ok(await confirmar(d, { challengeId: cd.challengeId, code: T.speakeasy.totp({ secret: secreto, encoding: 'base32' }) })).permiso;
    ok(await pedir('POST', '/api/auth/totp/disable', { token: d.token, cuerpo: { permiso: pd } })); comprobar((await estado(d)).enabled === false, 'no se quito la app');
    return [true, 'contrasena, correo y app'];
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
  ['F20', 'Google desde las apps: vuelve a la app que lo pidio, tambien si falla, y la web sigue igual', async (e) => {
    const verificador = crypto.randomBytes(32).toString('base64url');
    const canjear = (cuerpo) => pedir('POST', '/api/auth/google/exchange', { cuerpo });
    for (const app of ['repartidor', 'cliente']) {
      const u = await crearUsuario(e, { role: app === 'repartidor' ? 'delivery' : 'customer' });
      const g = await entrarConGoogle({ sub: `app-${app}`, name: 'X', email: u.email }, { app, reto: retoDe(verificador) });
      const vuelta = new URL(g.final); comprobar(vuelta.protocol === `ec.deliveo.${app}:` && vuelta.host === 'google' && !/eyJ/.test(g.final), `volvio a ${g.final}`);
      const s = ok(await canjear({ code: vuelta.searchParams.get('code'), verificador })); comprobar(s.user.id === u.id && s.accessToken && s.refreshToken, 'no abrio la sesion');
    }
    const d = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'email' });
    const g2 = await entrarConGoogle({ sub: 'app-2p', name: 'D', email: d.email }, { app: 'cliente', reto: retoDe(verificador) });
    comprobar(ok(await canjear({ code: new URL(g2.final).searchParams.get('code'), verificador })).requiresTwoFactor, 'no pidio dos pasos');
    const mal = await entrarConGoogle({ sub: 'app-mal', name: 'M', email: 'mal@prueba.invalid', email_verified: false }, { app: 'repartidor', reto: retoDe(verificador) });
    comprobar(mal.final === 'ec.deliveo.repartidor://google?error=google_auth_failed', `el error volvio a ${mal.final}`);
    // Un inicio en la app que se abandona no cambia a donde vuelve el siguiente de la web
    const web = await entrarConGoogle({ sub: 'app-web', name: 'W', email: 'web@prueba.invalid' }); comprobar(web.final.startsWith(`${T.FRONTEND}/auth/google/success#code=`), `la web volvio a ${web.final}`);
    ok(await canjear({ code: new URL(web.final).hash.slice(6) }));
    return [true, 'las dos apps, dos pasos, error y web'];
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
    // (10 + 1.50) x 2 = 23; -20% = 18.40; IVA 15% = 2.76; envio 2.50; total 23.66
    comprobar(order.subtotal === 23 && v.discountAmount === 4.6 && order.tax === 2.76 && order.total === 23.66, `importes: ${JSON.stringify(order)}`);
    ok(await pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: order.id, payment_method: 'cash' } }), 201);
    const d = ok(await pedir('GET', `/api/orders/${order.id}`, { token: u.token })).order;
    comprobar(d.items[0].extras[0].name === 'Queso' && Number(d.items[0].subtotal) === 23, 'detalle incorrecto');
    ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo }), 400);
    const sin = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) }), 201).order;
    comprobar(sin.total === 14, `sin cupon: ${sin.total}`);
    ok(await pedir('PATCH', `/api/orders/${sin.id}/cancel`, { token: u.token }));
    return [true, `total con cupon $${order.total}, sin cupon $${sin.total}`];
  }],
  ['F8', 'Tarjeta (simulada): se aprueba siempre, salvo la de prueba; se reintenta sobre el mismo pedido', async (e) => {
    const u = await crearUsuario(e); const p = await crearProducto(e, 10); const pagar = (o, mas) => pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: o.id, payment_method: 'card', ...mas } });
    const fila = async (o) => (await e.pool.query('SELECT status, payment_status FROM orders WHERE id=$1', [o.id])).rows[0];
    for (let i = 0; i < 25; i++) ok(await pagar(await crearPedido(e, u, { payment_method: 'card' }), { last_four: '4242' }), 201);
    const a = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { payment_method: 'card' }) }), 201).order;
    for (let i = 0; i < 5; i++) comprobar(/rechazada/.test(ok(await pagar(a, { last_four: '0002' }), 400).error), 'la tarjeta de prueba no se rechaza');
    ok(await pagar(a, {}), 400);
    comprobar((await fila(a)).status === 'pending', 'el rechazo cambio el pedido');
    await e.pool.query("UPDATE orders SET created_at = NOW() - INTERVAL '1 day' WHERE id=$1", [a.id]); await T.ejecutarTareas(e);
    comprobar((await fila(a)).status === 'pending', 'se confirmo solo sin pagar');
    ok(await pagar(a, { last_four: '4242' }), 201);
    const f = await fila(a); comprobar(f.status === 'placed' && f.payment_status === 'completed', `quedo ${f.status}/${f.payment_status}`);
    ok(await pagar(a, { last_four: '4242' }), 400);
    // Tarjetas guardadas: valida, la que se rechaza, vencida y ajena
    const guardar = async (x, num, ano) => (await e.pool.query(`INSERT INTO saved_cards (user_id,card_type,last_four_digits,cardholder_name,expiry_month,expiry_year) VALUES ($1,'visa',$2,'N',1,$3) RETURNING id`, [x.id, num, ano])).rows[0].id;
    const nuevo = () => crearPedido(e, u, { payment_method: 'card' });
    ok(await pagar(await nuevo(), { card_id: await guardar(u, '4242', 2040) }), 201);
    ok(await pagar(await nuevo(), { card_id: await guardar(u, '0002', 2040) }), 400);
    ok(await pagar(await nuevo(), { card_id: await guardar(await crearUsuario(e), '4242', 2040) }), 400);
    return [true, '25 de 25 aprobadas'];
  }],
  ['F12', 'Transferencia: el cliente sube el comprobante y el administrador lo ve y confirma', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const p = await crearProducto(e, 10); const { png, jpg, pdf } = T.ARCHIVOS;
    const b = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { payment_method: 'transfer' }) }), 201);
    comprobar(!('confirmationUrl' in b), 'todavia hay enlace de confirmacion');
    for (const archivo of [pdf, jpg, png]) {
      ok(await T.subirComprobante(b.order, u, archivo), 201);
      for (const x of [u, a]) {
        const r = await fetch(`${T.GW}/api/orders/${b.order.id}/receipt`, { headers: { Authorization: `Bearer ${x.token}` } });
        comprobar(r.status === 200 && r.headers.get('content-type') === archivo.tipo && r.headers.get('x-content-type-options') === 'nosniff', 'cabeceras incorrectas');
        comprobar(r.headers.get('content-disposition').startsWith(archivo === pdf ? 'attachment' : 'inline'), 'el PDF se abre dentro de la app');
        comprobar(Buffer.from(await r.arrayBuffer()).equals(archivo.contenido), 'el archivo llega cambiado');
      }
    }
    comprobar(ok(await pedir('GET', `/api/orders/${b.order.id}`, { token: a.token })).order.has_receipt === true, 'el detalle no dice que hay comprobante');
    comprobar(ok(await pedir('GET', '/api/orders', { token: u.token })).orders.find((o) => o.id === b.order.id).has_receipt === true, 'la lista no dice que hay comprobante');
    comprobar(ok(await pedir('GET', '/api/notifications', { token: a.token })).notifications.some((n) => n.related_order_id === b.order.id), 'el administrador no recibe aviso');
    ok(await pedir('POST', `/api/admin/orders/${b.order.id}/confirm-payment`, { token: a.token }));
    const d = ok(await pedir('GET', `/api/orders/${b.order.id}`, { token: u.token })).order;
    comprobar(d.status === 'placed' && d.payment_status === 'completed', 'no quedo pagado');
    ok(await pedir('POST', `/api/admin/orders/${b.order.id}/confirm-payment`, { token: a.token }), 400);
    ok(await pedir('PATCH', `/api/admin/orders/${b.order.id}/status`, { token: a.token, cuerpo: { status: 'preparing' } }));
    return [true, 'PDF, JPG y PNG'];
  }],
  ['F13', 'Cancelar devuelve el cupon y el dinero; el cupon de envio gratis descuenta; el efectivo se paga al entregar', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const p = await crearProducto(e, 10); const c = await crearCupon(e); const g = await crearCupon(e, { type: 'free_shipping', value: 0 });
    const hacer = async (mas) => ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, mas) }), 201).order;
    const fila = async (o) => (await e.pool.query('SELECT * FROM orders WHERE id=$1', [o.id])).rows[0];
    const o = await hacer({ couponId: c.id, payment_method: 'card' });
    ok(await pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: o.id, payment_method: 'card', last_four: '4242' } }), 201);
    ok(await pedir('PATCH', `/api/orders/${o.id}/cancel`, { token: u.token }));
    comprobar((await fila(o)).payment_status === 'refunded' && (await e.pool.query('SELECT status FROM payments WHERE order_id=$1', [o.id])).rows[0].status === 'refunded', 'sin reembolso');
    comprobar((await e.pool.query('SELECT current_uses FROM coupons WHERE id=$1', [c.id])).rows[0].current_uses === 0, 'el cupon sigue gastado');
    await hacer({ couponId: c.id });
    const v = ok(await pedir('POST', '/api/coupons/validate', { token: u.token, cuerpo: { code: g.code, subtotal: 10 } })); comprobar(v.freeShipping === true, 'no anuncia el envio gratis');
    const gratis = await hacer({ couponId: g.id }); comprobar(gratis.delivery_fee === 0 && gratis.total === 11.5, `envio gratis: ${JSON.stringify(gratis)}`);
    const t = await hacer({ payment_method: 'transfer' }); await T.subirComprobante(t, u); ok(await pedir('POST', `/api/admin/orders/${t.id}/confirm-payment`, { token: a.token }));
    ok(await pedir('PATCH', `/api/admin/orders/${t.id}/status`, { token: a.token, cuerpo: { status: 'cancelled' } })); comprobar((await fila(t)).payment_status === 'refund_pending', 'no queda por devolver');
    ok(await pedir('PATCH', `/api/admin/orders/${t.id}/status`, { token: a.token, cuerpo: { status: 'preparing' } }), 400);
    const f = await crearPedido(e, u, { status: 'delivering' }); ok(await pedir('PATCH', `/api/orders/${f.id}/confirm-delivery`, { token: u.token })); comprobar((await fila(f)).payment_status === 'completed', 'el efectivo no queda pagado');
    const h = (await e.pool.query('SELECT change_type, changed_by FROM order_status_history WHERE order_id=$1', [f.id])).rows; comprobar(h.length === 1 && h[0].changed_by === u.id, `historial repetido: ${h.length}`);
    return [true, 'ok'];
  }],
  ['F9', 'Recorrido completo: el restaurante prepara, el repartidor entrega con PIN y el cliente recibe avisos', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const d = await crearUsuario(e, { role: 'delivery' }); const l = await T.crearLocal(e); const p = l.producto;
    const { id } = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) }), 201).order;
    ok(await pedir('POST', `/api/restaurant/orders/${id}/accept`, { token: l.cuenta.token, cuerpo: { prep_minutes: 20 } })); ok(await pedir('POST', `/api/restaurant/orders/${id}/ready`, { token: l.cuenta.token }));
    comprobar(ok(await pedir('GET', '/api/delivery/available-orders', { token: d.token })).orders.some((o) => o.id === id), 'no aparece para repartir');
    ok(await pedir('POST', `/api/delivery/accept-order/${id}`, { token: d.token }));
    ok(await pedir('PATCH', `/api/delivery/mark-delivering/${id}`, { token: d.token }));
    const { delivery_pin: pin } = ok(await pedir('GET', `/api/orders/${id}`, { token: u.token })).order;
    ok(await pedir('PATCH', `/api/delivery/confirm-delivery/${id}`, { token: d.token, cuerpo: { pin } }));
    comprobar(ok(await pedir('GET', `/api/orders/${id}`, { token: u.token })).order.status === 'delivered', 'no quedo entregado');
    comprobar(ok(await pedir('GET', '/api/notifications', { token: u.token })).unread_count === 5, 'faltan avisos');
    // Un solo correo por pedido: el comprobante, al entregarse
    const correos = await T.correosDe(e, u.email); comprobar(correos.length === 1 && correos[0].texto.includes('Total: $14.00') && correos[0].texto.includes(`${T.FRONTEND}/orders/${id}`), `correos: ${correos.map((m) => m.asunto)}`);
    // Lo que cancela el sistema, la tarjeta aprobada y lo que hace un administrador en lugar del restaurante tambien avisan, una sola vez
    const auto = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) }), 201).order; await e.pool.query("UPDATE orders SET placed_at = NOW() - INTERVAL '1 day' WHERE id=$1", [auto.id]); await T.ejecutarTareas(e);
    const soporte = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) }), 201).order; ok(await pedir('PATCH', `/api/admin/orders/${soporte.id}/status`, { token: a.token, cuerpo: { status: 'preparing' } }));
    const tarjeta = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { payment_method: 'card' }) }), 201).order;
    ok(await pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: tarjeta.id, payment_method: 'card', last_four: '4242' } }), 201);
    for (const o of [auto, soporte, tarjeta]) { const n = Number((await e.pool.query("SELECT count(*) FROM notifications WHERE related_order_id=$1 AND type='status_changed'", [o.id])).rows[0].count); comprobar(n === 1, `${n} avisos de confirmacion`); }
    return [true, '5 avisos y 1 correo por pedido'];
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
  ['F15', 'Editar y elegir predeterminada en direcciones y tarjetas; el menu oculta lo que no se vende', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const p = await crearProducto(e);
    const nueva = async (mas) => ok(await pedir('POST', '/api/addresses', { token: u.token, cuerpo: { street: 'A', city: 'B', ...mas } }), 201).address;
    const d1 = await nueva({ is_default: true }); const d2 = await nueva();
    const editada = ok(await pedir('PATCH', `/api/addresses/${d2.id}`, { token: u.token, cuerpo: { street: 'Nueva', city: 'Loja', postal_code: '', reference: 'casa', is_default: true } })).address;
    comprobar(editada.street === 'Nueva' && editada.is_default === true, 'la direccion no se edito');
    const pred = async (ruta, lista) => ok(await pedir('GET', ruta, { token: u.token }))[lista].filter((x) => x.is_default).map((x) => x.id).join();
    comprobar(await pred('/api/addresses', 'addresses') === d2.id, 'hay varias predeterminadas');
    ok(await pedir('PATCH', `/api/addresses/${d1.id}`, { token: u.token, cuerpo: { street: ' ', city: 'B' } }), 400); ok(await pedir('POST', '/api/addresses', { token: u.token, cuerpo: { street: 'x'.repeat(300), city: 'B' } }), 400);
    ok(await pedir('PATCH', `/api/addresses/${ID}/default`, { token: u.token }), 404); comprobar(await pred('/api/addresses', 'addresses') === d2.id, 'una direccion inexistente borra la predeterminada');
    const tarjeta = (mas) => pedir('POST', '/api/cards', { token: u.token, cuerpo: { card_type: 'visa', last_four_digits: '4242', cardholder_name: 'N', expiry_month: 1, expiry_year: 2040, ...mas } });
    const t = ok(await tarjeta(), 201).card; ok(await tarjeta({ card_type: 'mastercard' }), 201); ok(await tarjeta(), 200);
    const hoy = new Date(); if (hoy.getMonth() > 0) ok(await tarjeta({ last_four_digits: '1111', expiry_month: hoy.getMonth(), expiry_year: hoy.getFullYear() }), 400);
    ok(await pedir('PATCH', `/api/cards/${ID}/default`, { token: u.token }), 404); comprobar(await pred('/api/cards', 'cards') === t.id, 'una tarjeta inexistente borra la predeterminada');
    // Una categoria oculta esconde sus productos en listado, busqueda, detalle y favoritos
    const oculta = ok(await pedir('POST', '/api/menu/admin/categories', { token: a.token, cuerpo: { name: 'Oculta', is_active: false } }), 201).category;
    const x = ok(await pedir('POST', '/api/menu/admin/products', { token: a.token, cuerpo: { name: 'Zapallo oculto', price: 5, category_id: oculta.id } }), 201).product;
    for (const ruta of ['products', 'products/search?q=zapallo', `categories/${oculta.id}/products`]) { const r = await pedir('GET', `/api/menu/${ruta}`); comprobar(r.estado === 200 && !r.datos.products.some((y) => y.id === x.id), `se ve en ${ruta} (${r.estado})`); }
    ok(await pedir('GET', `/api/menu/products/${x.id}`), 404); comprobar(ok(await pedir('GET', `/api/menu/products/${p.id}`)).product.is_available, 'el visible no aparece');
    for (const id of [x.id, p.id]) ok(await pedir('POST', `/api/favorites/${id}`, { token: u.token }), 201);
    const fav = ok(await pedir('GET', '/api/favorites', { token: u.token })).favorites; comprobar(fav.find((f) => f.id === x.id).is_available === false && fav.find((f) => f.id === p.id).is_available === true, 'favoritos no distingue lo no disponible');
    ok(await pedir('POST', `/api/menu/admin/products/${p.id}/extras`, { token: a.token, cuerpo: { name: 'Gratis', price: 0 } }), 201);
    return [true, 'ok'];
  }],
  ['F16', 'Administrador: rol repartidor, eliminar con historial, buscar pedidos por cliente', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' }); const u = await crearUsuario(e); const d = await crearUsuario(e); const libre = await crearUsuario(e);
    ok(await pedir('PATCH', `/api/users/${d.id}/role`, { token: a.token, cuerpo: { role: 'delivery' } })); ok(await pedir('PATCH', `/api/users/${d.id}/role`, { token: a.token, cuerpo: { role: 'jefe' } }), 400);
    comprobar(ok(await pedir('GET', '/api/users?role=delivery', { token: a.token })).users.some((x) => x.id === d.id), 'no se filtra por repartidor');
    const o = await crearPedido(e, u, { status: 'delivering' }); await e.pool.query('UPDATE orders SET delivery_person_id=$1 WHERE id=$2', [d.id, o.id]);
    for (const x of [u, d]) { const r = await pedir('DELETE', `/api/users/${x.id}`, { token: a.token }); comprobar(r.estado === 409 && /desact/i.test(r.datos.error), `borrar con pedidos: ${r.estado} ${r.texto}`); }
    comprobar((await e.pool.query('SELECT user_id FROM orders WHERE id=$1', [o.id])).rows[0].user_id === u.id, 'el pedido perdio a su cliente');
    ok(await pedir('DELETE', `/api/users/${libre.id}`, { token: a.token }));
    for (const buscar of [u.email.slice(0, 12), u.email.toUpperCase(), o.id.slice(0, 8)]) {
      const r = ok(await pedir('GET', `/api/admin/orders?search=${encodeURIComponent(buscar)}`, { token: a.token }));
      comprobar(r.orders.some((x) => x.id === o.id) && r.pagination.total === r.orders.length, `buscar "${buscar}": ${r.orders.length} de ${JSON.stringify(r.pagination)}`);
    }
    comprobar(ok(await pedir('GET', '/api/admin/orders?search=nadie-se-llama-asi', { token: a.token })).orders.length === 0, 'encuentra lo que no existe');
    comprobar('payment_status' in ok(await pedir('GET', '/api/admin/orders', { token: a.token })).orders[0], 'sin estado de pago');
    return [true, 'ok'];
  }],
  ['F17', 'Reportes: incluyen el ultimo dia, no suman cancelados y el neto descuenta el IVA', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' }); const u = await crearUsuario(e); const p = await crearProducto(e, 10);
    // Un mes lejano que ninguna otra prueba usa
    const hacer = async (status, dia) => { const o = await crearPedido(e, u, { status }); await e.pool.query("UPDATE orders SET created_at=$2, delivered_at=$2::timestamp + INTERVAL '30 min', updated_at=NOW(), subtotal=10, delivery_fee=2.5, tax=1.5, total=14 WHERE id=$1", [o.id, `${dia} 20:00`]); return o; };
    const o = await hacer('delivered', '2031-05-31'); await hacer('delivered', '2031-05-01'); await hacer('cancelled', '2031-05-31'); await hacer('delivered', '2031-06-01');
    await e.pool.query("INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal) VALUES ($1,$2,'Rep',2,5,10)", [o.id, p.id]);
    const pedirR = async (ruta) => ok(await pedir('GET', `/api/reports/${ruta}`, { token: a.token })); const mes = 'startDate=2031-05-01&endDate=2031-05-31';
    const v = (await pedirR(`sales?${mes}`)).totals; comprobar(v.totalOrders === 3 && v.totalRevenue === 28 && v.averageOrderValue === 14 && v.cancelledOrders === 1, `ventas ${JSON.stringify(v)}`);
    comprobar((await pedirR('sales?startDate=2031-05-31&endDate=2031-05-31')).totals.totalOrders === 2, 'un solo dia sale vacio');
    const f = (await pedirR('financial?month=5&year=2031')).data; comprobar(f.grossRevenue === 28 && f.taxCollected === 3 && f.netRevenue === 25, `financiero ${JSON.stringify(f)}`);
    const s = await pedirR(`orders-by-status?${mes}`); comprobar(s.totals.totalOrders === 3 && s.totals.totalRevenue === 28 && Number(s.totals.avgDeliveryHours) === 0.5, `por estado ${JSON.stringify(s.totals)}`);
    comprobar((await pedirR(`top-products?${mes}`)).data.some((x) => x.id === p.id && Number(x.total_quantity) === 2), 'productos');
    comprobar((await pedirR(`customers?${mes}`)).data.find((x) => x.id === u.id).total_orders === '2', 'clientes');
    for (const mala of ['sales?startDate=ayer&endDate=hoy', 'financial?month=13&year=2031', `top-products?${mes}&limit=x`]) ok(await pedir('GET', `/api/reports/${mala}`, { token: a.token }), 400);
    return [true, 'ok'];
  }],
  ['F14', 'Gmail: remitente y clave correctos, y nunca envia a direcciones de prueba', async (e) => {
    const probar = (servicio, archivo, llamada) => JSON.parse(execFileSync(process.execPath, ['-e', `
      const m = require('nodemailer'); const visto = { enviados: [] };
      m.createTransport = (o) => { visto.transporte = o; return { sendMail: async (c) => { visto.enviados.push(c); } }; };
      const c = require(${JSON.stringify(path.join(e.backend, servicio, 'src/servicios', archivo))});
      (async () => { for (const para of ['a@prueba.test', 'a@prueba.invalid', 'a@example.com', 'a@sub.example', 'real@dominio-real.ec']) await ${llamada}; console.log(JSON.stringify(visto)); })();`], {
      encoding: 'utf8', env: { SystemRoot: process.env.SystemRoot, NODE_PATH: path.join(e.backend, servicio, 'node_modules'), MAIL_MODE: 'gmail', GMAIL_USER: 'deliveo@prueba.test', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' },
    }));
    for (const [servicio, archivo, llamada] of [['ms1-autenticacion', 'correos-cuenta.js', "c.enviarCodigo(para, 'N', '123456')"], ['ms3-pedidos', 'correo.js', "c.enviar({ para, asunto: 'A', texto: 'T', html: 'H' })"]]) {
      const v = probar(servicio, archivo, llamada);
      comprobar(v.enviados.length === 1 && v.enviados[0].to === 'real@dominio-real.ec', `${servicio} envia a direcciones de prueba`);
      comprobar(v.transporte.service === 'gmail' && v.transporte.auth.pass === 'abcdefghijklmnop' && v.enviados[0].from.address === 'deliveo@prueba.test', `${servicio}: configuracion incorrecta`);
    }
    return [true, 'sin enviar nada: el envio esta simulado'];
  }],
];

module.exports = { permisos, flujos, todasLasRutas };
