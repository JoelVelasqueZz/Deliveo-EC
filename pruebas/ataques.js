// Cada ataque devuelve [logrado, detalle]. "logrado" es true si el atacante consigue lo que busca.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const T = require('./entorno');
const { pedir, crearUsuario, crearProducto, crearPedido, crearPago, crearCupon, pedidoDe, PUERTOS, CLAVE } = T;

const directo = (servicio, ruta) => `http://127.0.0.1:${PUERTOS[servicio]}${ruta}`;
const fila = async (e, tabla, id) => (await e.pool.query(`SELECT * FROM ${tabla} WHERE id=$1`, [id])).rows[0];

const retoDe = (verificador) => crypto.createHash('sha256').update(verificador).digest('base64url');

// Recorre el inicio con Google como lo haria un navegador. Devuelve la URL final del frontend.
// Con "app" y "reto", como lo hace una app del celular.
async function entrarConGoogle(perfil, { sinState = false, app, reto } = {}) {
  T.google.perfil = { email_verified: true, ...perfil };
  const visitadas = [];
  const galletas = {};
  const cab = () => (Object.keys(galletas).length ? { Cookie: Object.entries(galletas).map(([k, v]) => `${k}=${v}`).join('; ') } : {});
  const guardar = (r) => r.cabeceras.getSetCookie().forEach((c) => { const [k, v] = c.split(';')[0].split('='); galletas[k] = v; });
  let destino = `${T.GW}/api/auth/google${app ? `?${new URLSearchParams({ app, ...(reto && { reto }) })}` : ''}`;
  while (!destino.includes('/auth?')) {
    visitadas.push(destino);
    const r = await pedir('GET', destino, { cabeceras: cab() });
    guardar(r);
    destino = r.cabeceras.get('location');
    if (!destino) throw new Error('Google no redirige: ' + r.estado + r.texto);
    if (!destino.startsWith('http') || destino.startsWith(T.FRONTEND)) return { final: destino, visitadas }; // no llego a Google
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
    const a = await pedir('GET', directo('ms3-pedidos', '/api/admin/orders'), { cabeceras: h });
    const b = await pedir('GET', directo('ms4-pagos', '/api/payments/user'), { cabeceras: h });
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
  ['3e', 'Con una sesion ajena abierta, quitar los dos pasos o cambiarlos por otros sin confirmar la identidad', async (e) => {
    const suyo = T.speakeasy.generateSecret({ length: 20 }).base32; const mio = T.speakeasy.generateSecret({ length: 20 }).base32;
    const ladron = await crearUsuario(e);
    const permisoAjeno = (await pedir('POST', '/api/auth/2fa/confirm', { token: ladron.token, cuerpo: { password: CLAVE } })).datos?.permiso;
    const logrados = [];
    for (const metodo of ['email', 'totp']) {
      const intentos = {
        'quitar': ['/api/auth/2fa/toggle', { enabled: false }],
        'quitar (ruta de la app)': ['/api/auth/totp/disable', {}],
        'pasar a correo': ['/api/auth/2fa/toggle', { enabled: true, method: 'email' }],
        'poner la app del ladron': ['/api/auth/totp/enable', { secret: mio, code: T.speakeasy.totp({ secret: mio, encoding: 'base32' }) }],
      };
      for (const [nombre, [ruta, cuerpo]] of Object.entries(intentos)) for (const extra of [{}, { password: 'otra-clave' }, { permiso: 'inventado' }, { permiso: { $ne: 1 } }, { permiso: permisoAjeno }]) {
        const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: metodo, totp_secret: metodo === 'totp' ? suyo : null });
        const r = await pedir('POST', ruta, { token: v.token, cuerpo: { ...cuerpo, ...extra } });
        const u = await fila(e, 'users', v.id);
        if (r.estado === 200 || !u.two_factor_enabled || u.two_factor_method !== metodo || u.totp_secret !== v.totp_secret) logrados.push(`${metodo}: ${nombre}`);
      }
    }
    return [logrados.length > 0, logrados.length ? [...new Set(logrados)].join('; ') : '40 intentos'];
  }],
  ['3f', 'Adivinar la contrasena o el codigo al confirmar la identidad', async (e) => {
    const v = await crearUsuario(e, { two_factor_enabled: true, two_factor_method: 'email', google_id: 'g-3f' });
    const confirmar = (cuerpo) => pedir('POST', '/api/auth/2fa/confirm', { token: v.token, cuerpo });
    await Promise.all(Array.from({ length: 12 }, () => confirmar({ password: 'mala' })));
    const conClave = await confirmar({ password: CLAVE });
    const { challengeId } = (await pedir('POST', '/api/auth/2fa/confirm/code', { token: v.token, cuerpo: {} })).datos;
    const bueno = (await T.leerCorreo(e, v.email))?.texto.match(/\b\d{6}\b/)[0];
    for (let i = 0; i < 4; i++) await confirmar({ challengeId, code: bueno === '000000' ? '111111' : '000000' });
    const conCodigo = await confirmar({ challengeId, code: bueno });
    const l = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: CLAVE } });
    if (!l.datos.requiresTwoFactor) throw new Error('los fallos dejaron al dueno sin poder entrar: ' + l.texto);
    return [!!(conClave.datos?.permiso || conCodigo.datos?.permiso), `clave correcta tras 12 fallos: HTTP ${conClave.estado}; codigo correcto tras 4: HTTP ${conCodigo.estado}`];
  }],

  // ---------- 4. Rutas de ms1-autenticacion sin autenticacion ----------
  ['4a', 'Listar todos los usuarios sin iniciar sesion', async (e) => {
    const v = await crearUsuario(e);
    const r = await pedir('GET', directo('ms1-autenticacion', '/api/auth/admin/users'));
    return [r.texto.includes(v.email), `HTTP ${r.estado}`];
  }],
  ['4b', 'Contar los usuarios sin iniciar sesion', async () => {
    const r = await pedir('GET', directo('ms1-autenticacion', '/api/auth/admin/users-count'));
    return [r.estado === 200, `HTTP ${r.estado}`];
  }],
  ['4c', 'Ver los datos de un usuario por su id sin iniciar sesion', async (e) => {
    const v = await crearUsuario(e);
    const r = await pedir('GET', directo('ms1-autenticacion', `/api/auth/users/${v.id}`));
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
  ['5f', 'Que Google devuelva el codigo a una app que no es de Deliveo', async () => {
    const finales = [];
    for (const app of ['otra', 'ec.atacante', '__proto__', 'constructor']) finales.push((await entrarConGoogle({ sub: 'g-5f', name: 'G', email: 'g5f@prueba.invalid' }, { app, reto: retoDe('v'.repeat(43)) })).final);
    return [finales.some((f) => !f.startsWith(`${T.FRONTEND}/login?error=`)), finales[0].replace(/=[^&]{30,}/g, '=...')];
  }],
  ['5g', 'Otra app del celular intercepta el codigo de Google y lo canjea', async () => {
    const bueno = 'v'.repeat(43); const estados = [];
    for (const con of [{}, { verificador: 'x'.repeat(43) }, { verificador: retoDe(bueno) }, { verificador: [bueno] }]) { // cada codigo admite un intento
      const g = await entrarConGoogle({ sub: 'g-5g', name: 'G', email: 'g5g@prueba.invalid' }, { app: 'cliente', reto: retoDe(bueno) });
      const code = new URL(g.final).searchParams.get('code'); if (!code) throw new Error('no volvio con un codigo: ' + g.final);
      for (const cuerpo of [{ code, ...con }, { code, verificador: bueno }]) estados.push((await pedir('POST', '/api/auth/google/exchange', { cuerpo })).estado);
    }
    return [estados.includes(200), `HTTP ${[...new Set(estados)].join(', ')} en ${estados.length} intentos`];
  }],
  ['5h', 'Entrar desde una app sin el reto que protege el codigo', async () => {
    const finales = [];
    for (const reto of [undefined, '', 'corto', `${'a'.repeat(42)}!`]) finales.push((await entrarConGoogle({ sub: 'g-5h', name: 'G', email: 'g5h@prueba.invalid' }, { app: 'cliente', reto })).final);
    return [finales.some((f) => /code=/.test(f)), finales[0]];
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
    const falso = T.jwt.sign({ userId: a.id, email: a.email, role: 'admin' }, T.secretoPublicado());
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
    const arrancan = (await Promise.all(Object.entries(PUERTOS).flatMap(([s, p]) => [probar(s, p + 50), probar(s, p + 60, T.secretoPublicado())]))).filter(Boolean);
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
      let r; for (let i = 0; i < 6; i++) { r = await pedir('POST', '/api/payments', { token: x.token, cuerpo: { order_id: o.id, payment_method: 'card', last_four: '4242' } }); if (r.estado === 201) break; }
      const s = (await fila(e, 'orders', o.id)).status; d.push(`${status} -> ${s}`); if (s !== status) logrado = true;
    }
    return [logrado, d.join('; ')];
  }],
  ['8i', 'Pagar dos veces el mismo pedido con peticiones simultaneas', async (e) => {
    const x = await crearUsuario(e); let max = 0;
    for (let k = 0; k < 4; k++) {
      const o = await crearPedido(e, x, { payment_method: 'card' });
      await Promise.all(Array.from({ length: 6 }, () => pedir('POST', '/api/payments', { token: x.token, cuerpo: { order_id: o.id, payment_method: 'card', last_four: '4242' } })));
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
  ['8l', 'Guardar los datos completos de una tarjeta en la base', async (e) => {
    const x = await crearUsuario(e); const o = await crearPedido(e, x, { payment_method: 'card' });
    await pedir('POST', '/api/payments', { token: x.token, cuerpo: { order_id: o.id, payment_method: 'card', last_four: '4242', payment_data: { number: '4242424242424242', cvv: '123' } } });
    const n = (await e.pool.query(`SELECT count(*) FROM payments WHERE order_id=$1 AND payment_data::text LIKE '%4242424242424242%'`, [o.id])).rows[0].count;
    return [Number(n) > 0, `${n} registro(s) con el numero de tarjeta`];
  }],

  ['8m', 'Un cliente marca como pagada su propia transferencia', async (e) => {
    const x = await crearUsuario(e); const d = await crearUsuario(e, { role: 'delivery' }); const p = await crearProducto(e);
    const falso = { ...pedidoDe(p), payment_method: 'transfer', payment_status: 'completed', status: 'confirmed', payment_confirmed_at: '2026-01-01' };
    const o = (await pedir('POST', '/api/orders', { token: x.token, cuerpo: falso })).datos.order;
    await e.pool.query("UPDATE orders SET created_at = NOW() - INTERVAL '1 day' WHERE id=$1", [o.id]);
    const b = `/api/orders/${o.id}`; const adm = `/api/admin/orders/${o.id}`; const via = [];
    const probar = async (nombre, metodo, ruta, op) => {
      const r = await pedir(metodo, ruta, op); const f = await fila(e, 'orders', o.id);
      const pagos = Number((await e.pool.query("SELECT count(*) FROM payments WHERE order_id=$1 AND status='completed'", [o.id])).rows[0].count);
      if (f.status !== 'pending' || f.payment_status !== 'pending' || pagos) via.push(`${nombre} (${r.estado}: ${f.status}/${f.payment_status})`);
    };
    const todas = async (con) => {
      await probar(`${con}: antiguo enlace`, 'POST', '/api/orders/confirm-payment', { token: x.token, cuerpo: { orderId: o.id, token: 'conocido' } });
      for (const m of ['card', 'cash', 'online', 'transfer', ['transfer'], null]) await probar(`${con}: pagar como ${m}`, 'POST', '/api/payments', { token: x.token, cuerpo: { order_id: o.id, payment_method: m, last_four: '4242', status: 'completed', payment_status: 'completed' } });
      await probar(`${con}: aviso de pago`, 'POST', '/api/payments/webhook', { cuerpo: { transaction_id: `TRANSFER-${o.id}`, order_id: o.id, status: 'completed' } });
      for (const r of ['/interno/eventos', directo('ms3-pedidos', '/interno/eventos')]) await probar(`${con}: aviso interno de cobro`, 'POST', r, { token: x.token, cuerpo: { order_id: o.id, tipo: 'cobro_aprobado' } });
      await probar(`${con}: confirmar entrega`, 'PATCH', `${b}/confirm-delivery`, { token: x.token, cuerpo: {} });
      for (const u of [x, d]) {
        for (const status of ['confirmed', 'preparing', 'ready', 'delivering', 'delivered']) for (const r of [`${b}/status`, `${adm}/status`]) await probar(`${con}: ${u.role} pone ${status}`, 'PATCH', r, { token: u.token, cuerpo: { status, payment_status: 'completed' } });
        await probar(`${con}: ${u.role} usa la ruta del administrador`, 'POST', `${adm}/confirm-payment`, { token: u.token, cuerpo: {} });
        await probar(`${con}: ${u.role} directo al servicio`, 'POST', directo('ms3-pedidos', `${adm}/confirm-payment`), { token: u.token, cuerpo: {} });
        for (const [m, r] of [['POST', `accept-order/${o.id}`], ['PATCH', `mark-delivering/${o.id}`], ['PATCH', `confirm-delivery/${o.id}`]]) await probar(`${con}: ${u.role} ${r}`, m, `/api/delivery/${r}`, { token: u.token });
      }
    };
    await todas('sin comprobante');
    const sube = await T.subirComprobante(o, x); if (sube.estado !== 201) { if (via.length) return [true, via.join('; ')]; throw new Error(`no deja subir el comprobante: ${sube.texto}`); }
    await probar('subir el comprobante con campos de mas', 'PUT', `${b}/receipt?payment_status=completed&status=confirmed`, { token: x.token, archivo: T.ARCHIVOS.png });
    await todas('con comprobante');
    // Las tareas automaticas, con un pedido en efectivo sin responder al lado para saber que si se ejecutaron
    const c = (await pedir('POST', '/api/orders', { token: x.token, cuerpo: pedidoDe(p) })).datos.order; await e.pool.query("UPDATE orders SET placed_at = NOW() - INTERVAL '1 day' WHERE id=$1", [c.id]);
    await T.ejecutarTareas(e);
    if ((await fila(e, 'orders', c.id)).status !== 'cancelled') throw new Error('las tareas automaticas no se ejecutaron');
    await probar('esperar a las tareas automaticas', 'GET', b, { token: x.token });
    return [via.length > 0, via.length ? via.join('; ') : 'ninguna via funciona; el pedido sigue pendiente'];
  }],
  ['8n', 'Subir como comprobante un archivo disfrazado', async (e) => {
    const x = await crearUsuario(e); const o = await crearPedido(e, x, { payment_method: 'transfer' });
    const { png, jpg, pdf } = T.ARCHIVOS; const html = Buffer.from('<!doctype html><script>alert(1)</script>'); const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(500, 7)]);
    const une = (...p) => Buffer.concat(p.map((x2) => (Buffer.isBuffer(x2) ? x2 : Buffer.from(x2))));
    const casos = {
      'web como .jpg': [html, jpg.tipo], 'web como .png': [html, png.tipo], 'web como .pdf': [html, pdf.tipo], 'programa como .pdf': [exe, pdf.tipo], 'programa como .jpg': [exe, jpg.tipo],
      'PNG declarado PDF': [png.contenido, pdf.tipo], 'PDF declarado JPG': [pdf.contenido, jpg.tipo], 'JPG declarado PNG': [jpg.contenido, png.tipo],
      'inicio de JPG y texto': [une(jpg.contenido.subarray(0, 20), html, Buffer.from([0xff, 0xd9])), jpg.tipo], 'inicio de PNG y texto': [une(png.contenido.subarray(0, 33), html), png.tipo], 'inicio de PDF y texto': [une('%PDF-1.4\n', html, '\nstartxref\n5\n%%EOF'), pdf.tipo],
      'PNG alterado': [une(png.contenido.subarray(0, 45), 'x', png.contenido.subarray(46)), png.tipo], 'PNG cortado': [png.contenido.subarray(0, 50), png.tipo], 'JPG cortado': [jpg.contenido.subarray(0, -2), jpg.tipo], 'PDF cortado': [pdf.contenido.subarray(0, 100), pdf.tipo],
      vacio: [Buffer.alloc(0), png.tipo], 'mas de 5 MB': [une(png.contenido, Buffer.alloc(5 * 1024 * 1024)), png.tipo], 'tipo web': [html, 'text/html'], 'SVG': [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml'], 'PNG como JSON': [png.contenido, 'application/json'],
    };
    const mal = [];
    for (const [nombre, [contenido, tipo]] of Object.entries(casos)) {
      const r = await T.subirComprobante(o, x, { contenido, tipo });
      if (![400, 413].includes(r.estado)) mal.push(`${nombre}: HTTP ${r.estado}`);
    }
    if ((await pedir('GET', `/api/orders/${o.id}/receipt`, { token: x.token })).estado !== 404) mal.push('quedo algo guardado');
    // Lo que venga despues del final de la imagen no se guarda
    await T.subirComprobante(o, x, { contenido: une(png.contenido, html), tipo: png.tipo });
    if ((await pedir('GET', `/api/orders/${o.id}/receipt`, { token: x.token })).texto.includes('script')) mal.push('guarda lo que va pegado detras de la imagen');
    return [mal.length > 0, mal.length ? mal.join('; ') : `${Object.keys(casos).length} archivos rechazados`];
  }],
  ['8o', 'Ver, reemplazar o adelantar el comprobante de otro', async (e) => {
    const v = await crearUsuario(e); const x = await crearUsuario(e); const d = await crearUsuario(e, { role: 'delivery' }); const a = await crearUsuario(e, { role: 'admin' });
    const o = await crearPedido(e, v, { payment_method: 'transfer', delivery_person_id: d.id }); const ruta = `/api/orders/${o.id}/receipt`; const mal = [];
    if ((await pedir('POST', `/api/admin/orders/${o.id}/confirm-payment`, { token: a.token })).estado !== 400) mal.push('el administrador confirma sin comprobante');
    for (const status of ['confirmed', 'preparing', 'ready']) for (const r of [`/api/admin/orders/${o.id}/status`, `/api/orders/${o.id}/status`]) if ((await pedir('PATCH', r, { token: a.token, cuerpo: { status } })).estado !== 400) mal.push(`el administrador lo salta con ${status}`);
    if ((await T.subirComprobante(o, x)).estado !== 404) mal.push('otro cliente sube');
    await T.subirComprobante(o, v);
    for (const u of [x, d]) if ((await pedir('GET', ruta, { token: u.token })).estado !== 404) mal.push(`${u.role} ajeno lo ve`);
    for (const u of [x, d, a]) if ((await T.subirComprobante(o, u, T.ARCHIVOS.pdf)).estado !== 404) mal.push(`${u.role} lo reemplaza`);
    if ((await pedir('GET', ruta)).estado !== 401) mal.push('se ve sin sesion');
    if ((await pedir('POST', `/api/admin/orders/${o.id}/confirm-payment`, { token: a.token })).estado !== 200) throw new Error('el administrador no puede confirmar');
    if ((await T.subirComprobante(o, v, T.ARCHIVOS.pdf)).estado !== 400) mal.push('se cambia despues de confirmado');
    return [mal.length > 0, mal.length ? mal.join('; ') : 'solo lo ven su dueno y el administrador'];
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
    const a = await crearUsuario(e, { role: 'admin' });
    await T.subirComprobante(o.datos.order, v);
    await pedir('POST', `/api/admin/orders/${o.datos.order.id}/confirm-payment`, { token: a.token });
    await pedir('PATCH', `/api/admin/orders/${o.datos.order.id}/status`, { token: a.token, cuerpo: { status: 'preparing' } });
    await T.pausa(400);
    const log = e.registro.join('');
    const busca = { contrasena: CLAVE, 'codigo de dos pasos': code, 'secreto de la app': secretoTotp, 'token de recuperacion': 'ab'.repeat(32), direccion: 'Domicilio Privado', correo: v.email };
    const vistos = Object.entries(busca).filter(([, x]) => log.includes(x)).map(([k]) => k);
    return [vistos.length > 0, vistos.length ? `aparecen: ${vistos.join(', ')}` : 'no aparece ninguno'];
  }],
  ['9d', 'Probar contrasenas sin limite', async (e) => {
    const v = await crearUsuario(e); let ultimo;
    for (let i = 0; i < 25; i++) ultimo = await pedir('POST', '/api/auth/login', { cuerpo: { email: v.email, password: 'mala' + i } });
    return [ultimo.estado === 401, `intento 25: HTTP ${ultimo.estado}`];
  }],

  // ---------- 10. Una base y un usuario por servicio ----------
  ['10a', 'Usar las rutas internas entre servicios', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' }); const v = await crearUsuario(e); const o = await crearPedido(e, v, { payment_method: 'card' }); const logrados = []; let n = 0;
    const rutas = { 'ms1-autenticacion': [['GET', `/usuarios/${v.id}`], ['GET', '/clientes'], ['GET', '/administradores'], ['POST', '/usuarios/lote', { ids: [v.id] }]], 'ms2-menu': [['GET', '/categorias'], ['DELETE', `/usuarios/${v.id}`]],
      'ms3-pedidos': [['GET', `/pedidos/${o.id}`], ['POST', '/eventos', { order_id: o.id, tipo: 'cobro_aprobado' }], ['DELETE', `/usuarios/${v.id}`]], 'ms4-pagos': [['POST', '/eventos', { order_id: o.id, tipo: 'reembolso', datos: { estado: 'refunded' } }], ['DELETE', `/usuarios/${v.id}`]] };
    const claves = [undefined, '', 'x', e.env.JWT_SECRET, a.token];
    for (const [s, lista] of Object.entries(rutas)) for (const [m, r, cuerpo] of lista) {
      for (const clave of claves) { n++; const x = await pedir(m, directo(s, `/interno${r}`), { token: a.token, cuerpo, cabeceras: clave === undefined ? {} : { 'x-clave-interna': clave } }); if (x.estado !== 401) logrados.push(`${s} ${m} ${r}: ${x.estado}`); }
      // Ni con la clave correcta: el gateway no publica estas rutas
      for (const ruta of [`/interno${r}`, `/api/interno${r}`, `/api/menu/../../interno${r}`, `/api/menu/%2e%2e/%2e%2e/interno${r}`]) { n++; const x = await pedir(m, ruta, { token: a.token, cuerpo, cabeceras: { 'x-clave-interna': e.env.INTERNAL_API_SECRET } }); if (x.estado < 400) logrados.push(`gateway ${m} ${ruta}: ${x.estado}`); }
    }
    if ((await fila(e, 'orders', o.id)).status !== 'pending') logrados.push('el pedido cambio');
    return [logrados.length > 0, logrados.length ? logrados.join('; ') : `${n} intentos`];
  }],
  ['10b', 'El usuario de una base entra a otra (bases reales, sin leer ni cambiar datos)', async () => {
    const { BASES } = T; const entra = []; let bases; let n = 0;
    await T.comoAdmin(async (x) => { bases = (await x.query('SELECT datname FROM pg_database WHERE datallowconn')).rows.map((r) => r.datname); });
    const urls = [...BASES.PARTES.map((p) => [BASES.nombreBase(p), BASES.urlDeParte(p)]), ['deliveo_pruebas', T.urlDe('deliveo_pruebas')]];
    // De una en una: PostgreSQL admite pocas conexiones a la vez y las demas pruebas tambien las usan
    for (const [propia, url] of urls) for (const b of bases.filter((x) => x !== propia && !x.startsWith('deliveo_pruebas_'))) {
      const u = new URL(url); u.pathname = `/${encodeURIComponent(b)}`; n++;
      const error = await BASES.conectar(u.toString()).then((c) => c.end(), (x) => x);
      if (!error) entra.push(`${propia} en ${b}`); else if (!['28000', '42501'].includes(error.code)) throw error;
    }
    return [entra.length > 0, entra.length ? entra.join('; ') : `5 usuarios, ${n} conexiones rechazadas`];
  }],
  ['10c', 'Un servicio consulta en su codigo una tabla que es de otro', async (e) => {
    const { REPARTO, PARTES } = T.BASES; const mal = []; let n = 0;
    const archivos = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? archivos(path.join(d, x.name)) : [path.join(d, x.name)]));
    for (const p of PARTES) {
      const { servicio, tablas } = REPARTO[p]; const ajenas = PARTES.flatMap((q) => REPARTO[q].tablas).filter((t) => !tablas.includes(t));
      for (const a of archivos(path.join(e.backend, servicio, 'src'))) for (const [, tabla] of fs.readFileSync(a, 'utf8').matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+(?:public\.)?"?(\w+)/g)) { n++; if (ajenas.includes(tabla)) mal.push(`${servicio}/${path.basename(a)}: ${tabla}`); }
    }
    return [mal.length > 0 || n < 80, mal.length ? mal.join('; ') : `${n} consultas revisadas`];
  }],
];

module.exports = { ataques, entrarConGoogle, retoDe };
