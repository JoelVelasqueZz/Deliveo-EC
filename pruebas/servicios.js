// Una base por servicio: qué pasa si uno se cae a mitad de algo, si una petición o un aviso llegan dos veces,
// y que lo que antes era una sola base siga cuadrando. Cada prueba devuelve [funciona, detalle].
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const T = require('./entorno');
const { entrarConGoogle } = require('./ataques');
const { pedir, crearUsuario, crearProducto, crearPedido, crearPago, crearCupon, pedidoDe, CLAVE, BASES } = T;

const comprobar = (condicion, mensaje) => { if (!condicion) throw new Error(mensaje); };
const ok = (r, estado = 200) => { comprobar(r.estado === estado, `se esperaba HTTP ${estado} y llego ${r.estado}: ${r.texto.slice(0, 200)}`); return r.datos; };
const fila = async (e, tabla, id) => (await e.pool.query(`SELECT * FROM ${tabla} WHERE id=$1`, [id])).rows[0];
const contar = async (e, tabla, columna, valor) => Number((await e.pool.query(`SELECT count(*) FROM ${tabla} WHERE ${columna}=$1`, [valor])).rows[0].count);
const pagosDe = async (e, id) => (await e.pool.query('SELECT status, payment_method, amount FROM payments WHERE order_id=$1 ORDER BY created_at', [id])).rows;
const interno = (e, servicio, ruta, cuerpo) => pedir('POST', `${e.url(servicio)}/interno${ruta}`, { cuerpo, cabeceras: { 'x-clave-interna': e.env.INTERNAL_API_SECRET } });
/** Los avisos pendientes se reintentan cada 5 segundos. */
const esperar = async (condicion, mensaje) => {
  for (let i = 0; i < 60; i++) { if (await condicion()) return; await T.pausa(200); }
  throw new Error(mensaje);
};
/** Apaga un servicio, hace algo y lo vuelve a encender aunque falle. */
const sin = async (e, servicio, hacer) => {
  comprobar(await e.apagar(servicio), `${servicio} no se apago`);
  try { return await hacer(); } finally { comprobar(await e.encender(servicio), `${servicio} no volvio`); }
};

const servicios = [
  ['S1', 'Repetir la peticion de crear un pedido devuelve el mismo pedido', async (e) => {
    const u = await crearUsuario(e); const v = await crearUsuario(e); const p = await crearProducto(e); const c = await crearCupon(e);
    const cuerpo = pedidoDe(p, { request_id: crypto.randomUUID(), couponId: c.id });
    const crear = (quien) => pedir('POST', '/api/orders', { token: quien.token, cuerpo });
    const juntas = await Promise.all(Array.from({ length: 8 }, () => crear(u)));
    const despues = ok(await crear(u)).order;
    comprobar(juntas.every((r) => [200, 201].includes(r.estado) && r.datos.order.id === despues.id), juntas.map((r) => `${r.estado} ${r.texto.slice(0, 80)}`).join(' | '));
    comprobar(juntas.filter((r) => r.estado === 201).length === 1 && await contar(e, 'orders', 'user_id', u.id) === 1, 'se creo mas de un pedido');
    comprobar(await contar(e, 'coupon_usage', 'user_id', u.id) === 1 && await contar(e, 'notifications', 'user_id', u.id) === 1, 'el cupon o el aviso se repitieron');
    comprobar(ok(await crear(v), 201).order.id !== despues.id, 'el identificador de una persona sirve a otra');
    ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { request_id: 'x' }) }), 400);
    return [true, '8 a la vez y 1 despues: un solo pedido'];
  }],
  ['S2', 'Menu apagado: no se crea nada y el resto sigue', async (e) => {
    const u = await crearUsuario(e); const p = await crearProducto(e);
    await sin(e, 'ms2-menu', async () => {
      const r = await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) });
      comprobar(r.estado === 503 && /disponible/.test(r.datos.error), `crear: ${r.estado} ${r.texto}`);
      comprobar(ok(await pedir('GET', '/api/orders', { token: u.token })).total === 0, 'quedo un pedido a medias');
    });
    ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p) }), 201);
    return [true, 'HTTP 503 y ningun pedido'];
  }],
  ['S3', 'Autenticacion apagada: el menu publico sigue y nada con sesion pasa sin comprobarse', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' }); const p = await crearProducto(e);
    await sin(e, 'ms1-autenticacion', async () => {
      comprobar(ok(await pedir('GET', '/api/menu/products')).products.some((x) => x.id === p.id), 'el menu no responde');
      for (const [m, r, c] of [['GET', '/api/orders'], ['GET', '/api/admin/orders'], ['GET', '/api/favorites'], ['GET', '/api/cards'], ['DELETE', `/api/menu/admin/products/${p.id}`], ['POST', '/api/orders', pedidoDe(p)]]) {
        const x = await pedir(m, r, { token: a.token, cuerpo: c }); comprobar(x.estado === 503, `${m} ${r}: ${x.estado}`);
      }
    });
    ok(await pedir('GET', '/api/orders', { token: a.token })); comprobar(await fila(e, 'products', p.id), 'se borro el producto');
    return [true, 'HTTP 503 en 6 rutas con sesion'];
  }],
  ['S4', 'Pagos apagado: el pedido espera; cancelar, entregar y confirmar una transferencia se registran al volver', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const d = await crearUsuario(e, { role: 'delivery' }); const p = await crearProducto(e);
    const nuevo = async (metodo) => ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { payment_method: metodo }) }), 201).order;
    const pagar = (o) => pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: o.id, payment_method: 'card', last_four: '4242' } });
    const pagado = await nuevo('card'); ok(await pagar(pagado), 201);
    const transferencia = await nuevo('transfer'); ok(await T.subirComprobante(transferencia, u), 201);
    let espera; let efectivo;
    await sin(e, 'ms4-pagos', async () => {
      espera = await nuevo('card'); ok(await pagar(espera), 503); comprobar((await fila(e, 'orders', espera.id)).status === 'pending', 'el pedido sin pagar avanzo');
      ok(await pedir('PATCH', `/api/orders/${pagado.id}/cancel`, { token: u.token, cuerpo: {} })); comprobar((await fila(e, 'orders', pagado.id)).payment_status === 'refunded', 'el pedido no se cancelo');
      efectivo = await nuevo('cash'); await e.pool.query("UPDATE orders SET status='delivering', delivery_person_id=$2 WHERE id=$1", [efectivo.id, d.id]);
      ok(await pedir('PATCH', `/api/delivery/confirm-delivery/${efectivo.id}`, { token: d.token, cuerpo: { pin: (await fila(e, 'orders', efectivo.id)).delivery_pin } }));
      ok(await pedir('POST', `/api/admin/orders/${transferencia.id}/confirm-payment`, { token: a.token, cuerpo: {} }));
    });
    ok(await pagar(espera), 201);
    await esperar(async () => Number((await e.bases.pedidos.query('SELECT count(*) FROM pending_events WHERE delivered_at IS NULL')).rows[0].count) === 0, 'quedaron avisos sin enviar');
    for (const [o, metodo, estado] of [[pagado, 'card', 'refunded'], [efectivo, 'cash', 'completed'], [transferencia, 'transfer', 'completed']]) {
      const pagos = await pagosDe(e, o.id); comprobar(pagos.length === 1 && pagos[0].status === estado && pagos[0].payment_method === metodo && Number(pagos[0].amount) === o.total, `${metodo}: ${JSON.stringify(pagos)}`);
    }
    return [true, 'reembolso, efectivo y transferencia al dia'];
  }],
  ['S5', 'Pedidos se cae justo despues del cobro: se confirma solo al volver; si estaba cancelado, se devuelve', async (e) => {
    const u = await crearUsuario(e); const vivo = await crearPedido(e, u, { payment_method: 'card' }); const cancelado = await crearPedido(e, u, { payment_method: 'card', status: 'cancelled' });
    await sin(e, 'ms3-pedidos', async () => {
      // Lo que ms4-pagos guarda al cobrar, antes de avisar
      for (const o of [vivo, cancelado]) { const pago = await crearPago(e, o); await e.bases.pagos.query("INSERT INTO pending_events (order_id,type,payload) VALUES ($1,'cobro_aprobado',$2)", [o.id, { payment_id: pago.id }]); }
      await T.pausa(5500); // al menos un reintento con el servicio apagado
      const { rows } = await e.bases.pagos.query('SELECT attempts, last_error FROM pending_events WHERE order_id=$1', [vivo.id]); comprobar(rows[0].attempts > 0 && rows[0].last_error, 'no lo intento');
    });
    await esperar(async () => (await fila(e, 'orders', vivo.id)).status === 'confirmed' && (await pagosDe(e, cancelado.id))[0].status === 'refunded', 'no se puso al dia');
    comprobar((await fila(e, 'orders', vivo.id)).payment_status === 'completed' && await contar(e, 'notifications', 'related_order_id', vivo.id) === 1, 'sin pago o sin aviso');
    const c = await fila(e, 'orders', cancelado.id); comprobar(c.status === 'cancelled' && c.payment_status === 'refunded', `el cancelado quedo ${c.status}/${c.payment_status}`);
    return [true, 'confirmado uno, devuelto el otro'];
  }],
  ['S6', 'Recibir dos veces el mismo aviso no cambia nada', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' });
    const o = await crearPedido(e, u, { payment_method: 'card' }); const t = await crearPedido(e, u, { payment_method: 'transfer' }); const f = await crearPedido(e, u);
    const datos = { user_id: u.id, restaurant_id: e.restaurante, total: '20.00' };
    for (let i = 0; i < 3; i++) {
      ok(await interno(e, 'ms3-pedidos', '/eventos', { order_id: o.id, tipo: 'cobro_aprobado' }));
      ok(await interno(e, 'ms4-pagos', '/eventos', { order_id: t.id, tipo: 'transferencia_confirmada', datos: { ...datos, confirmado_por: a.id } }));
      ok(await interno(e, 'ms4-pagos', '/eventos', { order_id: f.id, tipo: 'efectivo_cobrado', datos }));
    }
    comprobar((await fila(e, 'orders', o.id)).status === 'confirmed' && await contar(e, 'notifications', 'related_order_id', o.id) === 1, 'el cobro repetido aviso dos veces');
    comprobar((await pagosDe(e, t.id)).length === 1 && (await pagosDe(e, f.id)).length === 1, 'se duplico un pago');
    for (let i = 0; i < 2; i++) { ok(await interno(e, 'ms3-pedidos', '/eventos', { order_id: o.id, tipo: 'pago_reembolsado', datos: { por: a.id } })); ok(await interno(e, 'ms4-pagos', '/eventos', { order_id: t.id, tipo: 'reembolso', datos: { estado: 'refund_pending' } })); }
    comprobar((await fila(e, 'orders', o.id)).status === 'cancelled' && (await pagosDe(e, t.id))[0].status === 'refund_pending', 'reembolsos');
    for (const s of ['ms3-pedidos', 'ms4-pagos']) for (const tipo of ['inventado', 'constructor', undefined]) ok(await interno(e, s, '/eventos', { order_id: o.id, tipo }), 400);
    return [true, 'cobro, transferencia, efectivo y reembolsos'];
  }],
  ['S7', 'Reembolso del administrador: cancela el pedido, devuelve el cupon y avisa', async (e) => {
    const u = await crearUsuario(e); const a = await crearUsuario(e, { role: 'admin' }); const p = await crearProducto(e); const c = await crearCupon(e);
    const o = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { payment_method: 'card', couponId: c.id }) }), 201).order;
    const { payment } = ok(await pedir('POST', '/api/payments', { token: u.token, cuerpo: { order_id: o.id, payment_method: 'card', last_four: '4242' } }), 201);
    ok(await pedir('POST', `/api/payments/${payment.id}/refund`, { token: a.token, cuerpo: {} })); ok(await pedir('POST', `/api/payments/${payment.id}/refund`, { token: a.token, cuerpo: {} }), 400);
    const f = await fila(e, 'orders', o.id); comprobar(f.status === 'cancelled' && f.payment_status === 'refunded' && await contar(e, 'coupon_usage', 'order_id', o.id) === 0, `${f.status}/${f.payment_status}`);
    const h = (await e.pool.query("SELECT changed_by FROM order_status_history WHERE order_id=$1 AND status='cancelled'", [o.id])).rows; comprobar(h.length === 1 && h[0].changed_by === a.id, 'el historial no dice quien fue');
    comprobar(ok(await pedir('GET', '/api/payments/user', { token: u.token })).payments[0].order_status === 'cancelled', 'historial de pagos');
    return [true, 'ok'];
  }],
  ['S8', 'Eliminar una cuenta borra sus datos en los cuatro servicios; si uno falla, se puede repetir', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' }); const p = await crearProducto(e);
    const conDatos = async () => {
      const u = await crearUsuario(e); const o = await crearPedido(e, u, { status: 'delivered' }); await crearPago(e, o);
      ok(await pedir('POST', '/api/addresses', { token: u.token, cuerpo: { street: 'A', city: 'B' } }), 201); ok(await pedir('POST', `/api/favorites/${p.id}`, { token: u.token }), 201);
      ok(await pedir('POST', '/api/cards', { token: u.token, cuerpo: { card_type: 'visa', last_four_digits: '4242', cardholder_name: 'N', expiry_month: 1, expiry_year: 2040 } }), 201);
      return { u, o };
    };
    const borrar = (id) => pedir('DELETE', `/api/users/${id}`, { token: a.token });
    const quedan = async (id) => { let n = 0; for (const t of ['addresses', 'favorites', 'saved_cards', 'orders', 'payments']) n += await contar(e, t, 'user_id', id); return n; };
    const uno = await conDatos(); ok(await borrar(uno.u.id));
    comprobar(await quedan(uno.u.id) === 0 && !(await fila(e, 'users', uno.u.id)) && await fila(e, 'orders', uno.o.id), 'quedaron datos o se borro el pedido');

    const dos = await conDatos();
    await sin(e, 'ms4-pagos', async () => { const r = await borrar(dos.u.id); comprobar(r.estado === 503 && /desactivada/.test(r.datos.error), `${r.estado} ${r.texto}`); });
    comprobar((await fila(e, 'users', dos.u.id)).is_active === false, 'la cuenta a medias sigue activa'); ok(await pedir('GET', '/api/orders', { token: dos.u.token }), 401);
    ok(await borrar(dos.u.id)); comprobar(await quedan(dos.u.id) === 0, 'el segundo intento no termino');

    const { u } = await conDatos(); await crearPedido(e, u, { status: 'preparing' }); const antes = await quedan(u.id); ok(await borrar(u.id), 409);
    comprobar((await fila(e, 'users', u.id)).is_active === true && await quedan(u.id) === antes, 'el rechazo cambio la cuenta');
    const deudor = await conDatos(); await e.pool.query("UPDATE orders SET status='cancelled', payment_status='refund_pending' WHERE id=$1", [deudor.o.id]); ok(await borrar(deudor.u.id), 409);
    return [true, 'completa, a medias y rechazada'];
  }],
  ['S9', 'Se distingue la cuenta solo de Google de la que tiene contrasena', async (e) => {
    const a = await crearUsuario(e, { role: 'admin' });
    const de = async (id) => { const r = await pedir('GET', `/api/users/${id}`, { token: a.token }); comprobar(!/google_id|password_hash|totp/.test(r.texto), 'la respuesta trae de mas'); return ok(r).user; };
    const login = (email, password = CLAVE) => pedir('POST', '/api/auth/login', { cuerpo: { email, password } });
    const n = ok(await pedir('POST', '/api/auth/register', { cuerpo: { email: 's9@prueba.invalid', password: CLAVE, name: 'N' } }), 201).user;
    let d = await de(n.id); comprobar(d.has_password === true && d.google === false, `registro ${JSON.stringify(d)}`);
    await entrarConGoogle({ sub: 'g-s9b', name: 'N', email: 's9@prueba.invalid' }); d = await de(n.id); comprobar(d.has_password === true && d.google === true, 'enlazar Google hizo olvidar la contrasena');
    await entrarConGoogle({ sub: 'g-s9', name: 'G', email: 's9g@prueba.invalid' }); const g = (await e.pool.query("SELECT id FROM users WHERE google_id='g-s9'")).rows[0].id;
    d = await de(g); comprobar(d.has_password === false && d.google === true, `google ${JSON.stringify(d)}`);
    ok(await pedir('POST', '/api/auth/password-reset/request', { cuerpo: { email: 's9g@prueba.invalid' } }));
    const token = new URL((await T.leerCorreo(e, 's9g@prueba.invalid')).texto.match(/http\S+/)[0]).searchParams.get('token');
    ok(await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token, newPassword: CLAVE } })); comprobar((await de(g)).has_password === true, 'recuperar la contrasena no cuenta');
    const dudosa = await crearUsuario(e, { google_id: 'g-s9c', two_factor_enabled: true, two_factor_method: 'email' }); const estado = async () => ok(await pedir('GET', '/api/auth/2fa/status', { token: dudosa.token }));
    comprobar((await de(dudosa.id)).has_password === null && (await estado()).codigoDisponible, 'la cuenta antigua'); ok(await login(dudosa.email, 'mala'), 401); comprobar((await de(dudosa.id)).has_password === null, 'fallar la contrasena la confirma');
    ok(await login(dudosa.email)); const s = await estado(); comprobar(s.tieneContrasena === true && s.codigoDisponible === false, 'entrar con contrasena no la confirma');
    ok(await pedir('POST', '/api/auth/2fa/confirm/code', { token: dudosa.token, cuerpo: {} }), 400);
    return [true, 'registro, Google, recuperacion y cuenta antigua'];
  }],
  ['S10', 'Varios restaurantes: no se mezclan en un pedido, una categoria ni un cupon', async (e) => {
    const u = await crearUsuario(e); const otro = (await T.crearRestaurante(e, { name: 'Otro' })).id;
    const p = await crearProducto(e); const q = await crearProducto(e, 7, otro); await e.pool.query('UPDATE products SET preparation_time=25 WHERE id=$1', [q.id]);
    const items = [p, q].map((x) => ({ product_id: x.id, quantity: 1 }));
    const r = await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { items }) }); comprobar(r.estado === 400 && /mismo restaurante/.test(r.datos.error), `${r.estado} ${r.texto}`);
    const { id } = ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(q) }), 201).order;
    const it = (await e.pool.query('SELECT * FROM order_items WHERE order_id=$1', [id])).rows[0]; comprobar((await fila(e, 'orders', id)).restaurant_id === otro && it.preparation_minutes === 25, 'el pedido no guarda restaurante o minutos');
    const c = await crearCupon(e); await e.pool.query('UPDATE coupons SET restaurant_id=$1 WHERE id=$2', [otro, c.id]);
    ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(p, { couponId: c.id }) }), 400); ok(await pedir('POST', '/api/orders', { token: u.token, cuerpo: pedidoDe(q, { couponId: c.id }) }), 201);
    const mal = await e.pool.query('UPDATE products SET category_id=$1 WHERE id=$2', [q.category_id, p.id]).then(() => null, (x) => x.code); comprobar(mal === '23503', 'la base deja mezclar categorias');
    await e.pool.query('DELETE FROM products WHERE id=$1', [q.id]); comprobar(ok(await pedir('GET', `/api/orders/${id}`, { token: u.token })).order.items[0].product_name === 'Producto', 'el pedido perdio su producto');
    return [true, 'ok'];
  }],
  ['S11', 'Copiar los datos de la base antigua: ensayo con datos inventados', async () => {
    const vieja = `${T.BD}_vieja`; const nuevas = Object.fromEntries(BASES.PARTES.map((p) => [p, `${T.BD}_copia_${p}`])); const nombres = [vieja, ...Object.values(nuevas)];
    await T.borrarBases(nombres); await T.comoAdmin(async (x) => { for (const n of nombres) await x.query(`CREATE DATABASE ${n} TEMPLATE template0`); });
    const conexiones = {}; const env = { ...process.env, ORIGEN_DATABASE_URL: T.urlDe(vieja) };
    try {
      const o = conexiones.vieja = await BASES.conectar(T.urlDe(vieja));
      await o.query(require('fs').readFileSync(path.join(T.RAIZ, 'base-de-datos/esquema-antiguo.sql'), 'utf8').split('\n').filter((l) => !l.startsWith('\\')).join('\n')); await o.query("SET search_path = public");
      const hash = await T.bcrypt.hash('x', 4); const U = Object.fromEntries(['normal', 'invalida', 'google', 'recuperada'].map((n) => [n, crypto.randomUUID()]));
      for (const [n, h, g] of [['normal', hash, null], ['invalida', '$2b$10$corto', null], ['google', hash, 'g1'], ['recuperada', hash, 'g2']]) await o.query('INSERT INTO users (id,email,password_hash,name,google_id) VALUES ($1,$2,$3,$2,$4)', [U[n], `${n}@prueba.invalid`, h, g]);
      await o.query("INSERT INTO password_reset_tokens (user_id,token,expires_at,is_used) VALUES ($1,'a',now(),true), ($2,'b',now(),false)", [U.recuperada, U.google]);
      const c = (await o.query("INSERT INTO categories (name) VALUES ('C') RETURNING id")).rows[0].id; const p = (await o.query("INSERT INTO products (category_id,name,price,preparation_time) VALUES ($1,'P',9.99,33) RETURNING id", [c])).rows[0].id;
      await o.query('INSERT INTO favorites (user_id,product_id) VALUES ($1,$2)', [U.normal, p]);
      const orden = async (metodo) => (await o.query("INSERT INTO orders (user_id,subtotal,total,payment_method,status) VALUES ($1,9.99,11.49,$2,'delivered') RETURNING id", [U.normal, metodo])).rows[0].id;
      const pagada = await orden('card'); const rechazada = await orden('card'); await o.query("INSERT INTO order_items (order_id,product_id,product_name,quantity,unit_price,subtotal) VALUES ($1,$2,'P',1,9.99,9.99)", [pagada, p]);
      await o.query("INSERT INTO payments (order_id,amount,status,payment_method,payment_data,created_at) VALUES ($1,11.49,'completed','card','{\"a\": 1}','2026-01-02 03:04:05.123456'), ($2,11.49,'failed','card',null,now())", [pagada, rechazada]);
      for (const parte of BASES.PARTES) { env[`${parte.toUpperCase()}_DATABASE_URL`] = T.urlDe(nuevas[parte]); conexiones[parte] = await BASES.conectar(T.urlDe(nuevas[parte])); await BASES.aplicarEsquema(conexiones[parte], parte); }
      const migrar = (...args) => { const r = spawnSync(process.execPath, [path.join(T.RAIZ, 'base-de-datos/migrar.js'), ...args], { env, encoding: 'utf8' }); return { codigo: r.status, texto: r.stdout + r.stderr }; };
      const r1 = migrar(); comprobar(r1.codigo === 0 && /Todo coincide/.test(r1.texto), r1.texto.slice(-400));
      const claves = Object.fromEntries((await conexiones.autenticacion.query('SELECT id, has_password FROM users')).rows.map((x) => [x.id, x.has_password]));
      comprobar(claves[U.normal] === true && claves[U.invalida] === false && claves[U.google] === null && claves[U.recuperada] === true, JSON.stringify(claves));
      const { rows: os } = await conexiones.pedidos.query('SELECT id, payment_status, payment_confirmed_at::text AS f, restaurant_id FROM orders'); const de = (id) => os.find((x) => x.id === id);
      comprobar(de(pagada).payment_status === 'completed' && de(pagada).f === '2026-01-02 03:04:05.123456' && de(rechazada).payment_status === 'pending', JSON.stringify(os));
      comprobar((await conexiones.pedidos.query('SELECT preparation_minutes m FROM order_items')).rows[0].m === 33, 'minutos'); const res = (await conexiones.menu.query('SELECT * FROM restaurants')).rows; comprobar(res.length === 1 && res[0].name === 'Restaurante principal' && os.every((x) => x.restaurant_id === res[0].id), 'restaurante');
      comprobar((await conexiones.pagos.query('SELECT user_id FROM payments')).rows.every((x) => x.user_id === U.normal), 'pagos sin cliente');
      comprobar(migrar().codigo === 1 && migrar('--rehacer').codigo === 0 && migrar('--verificar').codigo === 0, 'repetir la copia');
      await conexiones.pagos.query("UPDATE payments SET amount = amount + 1 WHERE order_id=$1", [pagada]); const r2 = migrar('--verificar'); comprobar(r2.codigo === 1 && /payments.amount: sumaba 22.98 y suma 23.98/.test(r2.texto), 'no detecta una diferencia');
      await conexiones.menu.query('INSERT INTO favorites (user_id,product_id) VALUES ($1,$2)', [U.google, p]); const r3 = migrar('--rehacer'); comprobar(r3.codigo === 1 && /No se borra nada/.test(r3.texto), 'borraria datos nuevos');
      return [true, 'copia, repite, detecta diferencias y no pisa datos nuevos'];
    } finally { await Promise.all(Object.values(conexiones).map((x) => x.end())); await T.borrarBases(nombres); }
  }],
  ['S12', 'Nombres nuevos en las bases: se aplican, se repiten, se deshacen y respetan lo ajeno', async (e) => {
    const guion = path.join(T.RAIZ, 'base-de-datos/actualizar-nombres.js'); const { IMAGENES, NOTAS } = require(guion);
    const env = { ...process.env, MENU_DATABASE_URL: T.urlDe(T.baseDe('menu')), PEDIDOS_DATABASE_URL: T.urlDe(T.baseDe('pedidos')) };
    const correr = (...args) => { const r = spawnSync(process.execPath, [guion, ...args], { env, encoding: 'utf8' }); comprobar(r.status === 0, r.stderr); return r.stdout.match(/\d+/g).map(Number); };
    const nota = async () => { const x = await BASES.conectar(env.PEDIDOS_DATABASE_URL); try { return (await x.query("SELECT col_description('orders'::regclass, attnum) t FROM pg_attribute WHERE attrelid='orders'::regclass AND attname='payment_status'")).rows[0].t; } finally { await x.end(); } };
    const { category_id: c } = await crearProducto(e); const viejas = IMAGENES.map(([v]) => v); const nuevas = IMAGENES.map(([, n]) => n);
    const ajenas = ['https://sitio.invalid/assets/pizza.png', `${viejas[1]}?v=2`, '/assets/mia.png'];
    const sinArchivo = nuevas.filter((n) => !require('fs').existsSync(path.join(T.RAIZ, 'frontend/public', n))); comprobar(!sinArchivo.length, `faltan ${sinArchivo}`);
    await e.pool.query('UPDATE categories SET image_url=$2 WHERE id=$1', [c, viejas[0]]);
    for (const [n, ruta] of [...viejas, ...ajenas].entries()) await e.pool.query('INSERT INTO products (category_id,restaurant_id,name,price,image_url) SELECT id,restaurant_id,$2,1,$3 FROM categories WHERE id=$1', [c, `Imagen ${n}`, ruta]);
    const rutas = async () => (await e.pool.query("SELECT image_url FROM products WHERE category_id=$1 AND name LIKE 'Imagen %' ORDER BY substr(name, 8)::int", [c])).rows.map((x) => x.image_url).join();
    comprobar(await nota() === NOTAS[1], 'el esquema y el script no dicen lo mismo');
    for (const [orden, args, hechos, quedan, texto] of [['aplicar', [], viejas.length, nuevas, 1], ['repetir', [], 0, nuevas, 1], ['deshacer', ['--deshacer'], viejas.length, viejas, 0], ['volver a aplicar', [], viejas.length, nuevas, 1]]) {
      const [categorias, productos] = correr(...args);
      comprobar(categorias === Math.sign(hechos) && productos === hechos && await rutas() === [...quedan, ...ajenas].join() && await nota() === NOTAS[texto], `falla al ${orden}`);
    }
    return [true, `${IMAGENES.length} imagenes`];
  }],
  ['S13', 'Las piezas repetidas a proposito son iguales en todos los servicios', async (e) => {
    // Cada servicio tiene su copia para no depender de otro. Si cambias una, cambia todas.
    const TODOS = ['ms1-autenticacion', 'ms2-menu', 'ms3-pedidos', 'ms4-pagos'];
    const COPIAS = {
      'configuracion/base-de-datos.js': TODOS,
      'configuracion/entorno.js': TODOS,
      'servicios/interno.js': TODOS,
      'intermediarios/verificar-sesion.js': TODOS.slice(1), // ms1 lo comprueba en su propia base
      'intermediarios/alcance.js': ['ms2-menu', 'ms3-pedidos'],
      'servicios/eventos.js': ['ms3-pedidos', 'ms4-pagos'],
      'servicios/correo.js': ['ms1-autenticacion', 'ms3-pedidos'],
      'servicios/plantilla-correo.js': ['ms1-autenticacion', 'ms3-pedidos'],
      'servicios/logo-correo.png': ['ms1-autenticacion', 'ms3-pedidos'],
    };
    const leer = (servicio, archivo) => require('fs').readFileSync(path.join(e.backend, servicio, 'src', archivo), 'utf8').replace(/\r\n/g, '\n');
    for (const [archivo, [primero, ...otros]] of Object.entries(COPIAS)) {
      for (const otro of otros) comprobar(leer(otro, archivo) === leer(primero, archivo), `${archivo} no es igual en ${primero} y ${otro}`);
    }
    return [true, `${Object.keys(COPIAS).length} piezas`];
  }],
  ['S14', 'Fotos de los platos: los datos de ejemplo las tienen todas, y el guion las pone, se repite, se deshace y respeta lo ajeno', async (e) => {
    const guion = path.join(T.RAIZ, 'base-de-datos/poner-fotos.js'); const { FOTOS } = require(guion);
    const platos = require('../base-de-datos/ejemplo.json').restaurantes.flatMap((r) => r.categorias.flatMap((c) => c.productos.map((p) => [r.name, p.name, p.image_url])));
    const malos = platos.filter(([, , foto]) => !foto || !require('fs').existsSync(path.join(T.RAIZ, 'frontend/public', foto))); comprobar(!malos.length, `sin foto: ${malos.map((m) => m[1])}`);
    const claves = platos.map(String); const distintas = FOTOS.filter((f) => !claves.includes(String(f))); comprobar(!distintas.length, `el guion y los datos de ejemplo no coinciden en ${distintas}`);
    const env = { ...process.env, MENU_DATABASE_URL: T.urlDe(T.baseDe('menu')) };
    const correr = (...args) => { const r = spawnSync(process.execPath, [guion, ...args], { env, encoding: 'utf8' }); comprobar(r.status === 0, r.stderr); return Number(r.stdout.match(/\d+/)[0]); };
    const locales = {}; for (const nombre of new Set(FOTOS.map(([r]) => r))) locales[nombre] = (await T.crearRestaurante(e, { name: nombre })).id;
    const otro = (await T.crearRestaurante(e)).id;
    const poner = async (local, nombre, foto) => { const { id } = await crearProducto(e, 10, local); await e.pool.query('UPDATE products SET name=$2, image_url=$3 WHERE id=$1', [id, nombre, foto]); return id; };
    const ids = []; for (const [r, plato] of FOTOS) ids.push(await poner(locales[r], plato, null));
    const [local, plato] = FOTOS[0]; const ajenos = [await poner(locales[local], plato, 'https://sitio.invalid/mia.jpg'), await poner(otro, plato, null), await poner(locales[local], 'Otro plato', null)];
    const fotos = async (lista) => String((await e.pool.query('SELECT image_url FROM products WHERE id = ANY($1::uuid[]) ORDER BY array_position($1::uuid[], id)', [lista])).rows.map((x) => x.image_url));
    const nuevas = String(FOTOS.map(([, , f]) => f)); const vacias = String(FOTOS.map(() => null)); const deAntes = await fotos(ajenos);
    for (const [orden, args, hechos, quedan] of [['poner', [], FOTOS.length, nuevas], ['repetir', [], 0, nuevas], ['deshacer', ['--deshacer'], FOTOS.length, vacias], ['volver a poner', [], FOTOS.length, nuevas]]) {
      comprobar(correr(...args) === hechos && await fotos(ids) === quedan && await fotos(ajenos) === deAntes, `falla al ${orden}`);
    }
    return [true, `${platos.length} platos con foto, ${FOTOS.length} las pone el guion`];
  }],
];

module.exports = { servicios };
