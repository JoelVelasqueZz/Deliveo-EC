// Los datos de demostracion: el guion se repite, se deshace, no toca lo ajeno ni envia correos, y con sus cuentas se puede
// pedir y entregar un pedido nuevo. Corren en orden y sobre las bases del lote, con los servicios encendidos.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const T = require('./entorno');
const { comprobar, ok, como } = require('./restaurantes');
const { pedirA, pagar, llevarA, fila } = require('./pedido-completo');
const { ponerRestaurante, ponerCupones } = require('../base-de-datos/ejemplo');
const { restaurantes, cupones } = require('../base-de-datos/ejemplo.json');
const { NUESTRO, marcada, deAcceso } = require('../base-de-datos/demostracion/nuestro');
const { MARCA_ACCESO } = require('../base-de-datos/demostracion/generar');

const { SUMAS_RESTAURANTE } = require('../backend/ms3-pedidos/src/servicios/dinero');

const CAMPOS = 'orders_count, sales, discounts, tax, commission, courier_cost, payout, cash_collected, amount';
const CLAVE_DEMO = 'Clave-De-Demo-1';
const DE_ANTES = 'mis notas\ncliente@otro.example: una clave de antes'; // sin salto final, a proposito
const archivo = (e) => path.join(e.correos, 'cuentas.txt');
const guion = (e, nombre, args = [], { clave = null, entrada } = {}) => {
  const env = { ...process.env, CUENTAS_DEMO: archivo(e) }; delete env.CLAVE_DEMO; if (clave) env.CLAVE_DEMO = clave;
  for (const p of T.BASES.PARTES) env[`${p.toUpperCase()}_DATABASE_URL`] = T.urlDe(T.baseDe(p));
  // Sin bloquear: las conexiones abiertas con los servicios se cortarían mientras tanto
  return new Promise((listo) => {
    const p = spawn(process.execPath, [path.join(T.RAIZ, 'base-de-datos', `${nombre}.js`), ...args], { env }); let texto = '';
    p.stdout.on('data', (d) => { texto += d; }); p.stderr.on('data', (d) => { texto += d; }); p.on('close', (codigo) => listo({ codigo, texto })); p.stdin.end(entrada ?? '');
  });
};
const bien = (r) => { comprobar(r.codigo === 0, r.texto.slice(-900)); return r.texto; };
const falla = (r, dice) => comprobar(r.codigo === 1 && dice.test(r.texto), `se esperaba ${dice} y dijo: ${r.texto.slice(-300)}`);
const contar = async (e, parte, tabla, donde) => (await e.bases[parte].query(`SELECT COUNT(*)::int AS n FROM ${tabla} t WHERE ${donde}`)).rows[0].n;
const entrar = async (email, password) => ({ token: ok(await T.pedir('POST', '/api/auth/login', { cuerpo: { email, password } })).accessToken });

/** Todo lo que habia antes de ejecutar el guion, fila por fila. */
const foto = async (e, ids) => {
  const partes = [];
  for (const [parte, tabla, columna] of [['autenticacion', 'users', 'id'], ['autenticacion', 'refresh_tokens', 'user_id'], ['pedidos', 'orders', 'user_id'], ['pedidos', 'addresses', 'user_id'], ['pedidos', 'notifications', 'user_id'], ['pedidos', 'coupon_usage', 'user_id'], ['pedidos', 'reviews', 'user_id'], ['pagos', 'payments', 'user_id'], ['menu', 'favorites', 'user_id']]) {
    partes.push(`${tabla} ${(await e.bases[parte].query(`SELECT to_jsonb(t)::text AS f FROM ${tabla} t WHERE ${columna} = ANY($1::uuid[]) ORDER BY 1`, [ids])).rows.map((r) => r.f).join('\n')}`);
  }
  partes.push(`menu ${(await e.bases.menu.query('SELECT to_jsonb(t)::text AS f FROM restaurants t ORDER BY 1')).rows.map((r) => r.f)}`);
  return partes.join('\n');
};

const demostracion = [
  ['M1', 'El guion de demostracion crea datos que cumplen las reglas, se repite, se deshace y no toca lo ajeno', async (e) => {
    falla(await guion(e, 'demo'), /no están los restaurantes de ejemplo/);
    for (const r of restaurantes) await ponerCupones(e.bases.pedidos, r.cupones, await ponerRestaurante(e.bases.menu, r)); await ponerCupones(e.bases.pedidos, cupones);
    // Lo ajeno: una cuenta con pedido, resena y cupon usado; un repartidor; y dos cuentas con los correos de la demostracion que ya existian
    const local = (await e.bases.menu.query("SELECT r.*, (SELECT to_jsonb(p) FROM products p WHERE p.restaurant_id = r.id ORDER BY price DESC LIMIT 1) AS producto FROM restaurants r WHERE name = 'Palillo Cometa'")).rows[0];
    const cuentaLocal = await T.crearUsuario(e, { role: 'restaurant', restaurant_id: local.id, email: 'palillo-cometa@deliveo.example' }); const l = { ...local, cuenta: cuentaLocal };
    const [u, d, viejo] = [await T.crearUsuario(e), await T.crearUsuario(e, { role: 'delivery' }), await T.crearUsuario(e, { role: 'admin', email: 'admin@deliveo.example' })];
    const q = { local: como(cuentaLocal), reparto: como(d) }; const cupon = (await e.bases.pedidos.query("SELECT id FROM coupons WHERE code = 'COMETA10'")).rows[0].id;
    const mio = await pedirA(u, l, { couponId: cupon, items: [{ product_id: l.producto.id, quantity: 3 }] }); await llevarA(e, q, mio, 'delivered'); ok(await como(u)('POST', `/api/orders/${mio.id}/review`, { restaurant_rating: 2, courier_rating: 3, comment: 'Mío' }), 201);
    const ajenos = [u.id, d.id, viejo.id, cuentaLocal.id]; let antes = await foto(e, ajenos); const correos = T.correosDe ? fs.readdirSync(e.correos).length : 0; fs.writeFileSync(archivo(e), DE_ANTES);
    const usos = async () => (await e.bases.pedidos.query('SELECT code, current_uses FROM coupons WHERE user_id IS NULL ORDER BY code')).rows.map((c) => `${c.code} ${c.current_uses}`).join(); const usosAntes = await usos();
    const igual = async (cuando) => comprobar(await foto(e, ajenos) === antes, `cambia lo ajeno al ${cuando}`);

    const primera = bien(await guion(e, 'demo')); await igual('crear'); comprobar(/no son de este guion/.test(primera) && /admin@deliveo\.example/.test(primera.split('no son de este guion')[1]), 'no dice que cuentas ya existian');
    const texto = fs.readFileSync(archivo(e), 'utf8'); comprobar(texto.startsWith(DE_ANTES), 'pisa el archivo de cuentas'); const clave = texto.match(/Contraseña: (\S+)/)[1];
    comprobar(!primera.includes(clave) && !texto.slice(DE_ANTES.length).includes('admin@') && !texto.includes('palillo-cometa@'), 'muestra la clave, o la anota para una cuenta ajena');
    const reglas = bien(await guion(e, 'reglas-demo')); comprobar(/TODO BIEN/.test(reglas) && !/CAMBIÓ|NO CUMPLE/.test(reglas), reglas.slice(-900));
    const creadas = (await e.bases.autenticacion.query(`SELECT id, email, role, password_hash FROM users t WHERE ${marcada('id')} OR ${deAcceso('id')}`)).rows;
    comprobar(creadas.length > 55 && creadas.every((c) => c.email.endsWith('@deliveo.example')), 'correos de otro dominio'); comprobar(creadas.filter((c) => c.id.endsWith(MARCA_ACCESO)).map((c) => c.email).sort().join() === 'brote-contento@deliveo.example,cliente@deliveo.example,dulce-trasnoche@deliveo.example,la-esquina-naranja@deliveo.example,limon-marinero@deliveo.example,repartidor@deliveo.example', 'cuentas para entrar');
    ok(await T.pedir('POST', '/api/auth/login', { cuerpo: { email: 'carlos.zambrano@deliveo.example', password: clave } }), 401); await entrar('cliente@deliveo.example', clave);

    // Repetir: ni cuentas nuevas ni otra clave, y nada duplicado
    const cuantos = await contar(e, 'pedidos', 'orders', marcada('id')); comprobar(!/Cuentas nuevas/.test(bien(await guion(e, 'demo')))); await igual('repetir'); const otra = await contar(e, 'pedidos', 'orders', marcada('id'));
    comprobar(otra > cuantos * 0.8 && otra < cuantos * 1.2 && fs.readFileSync(archivo(e), 'utf8') === texto && await contar(e, 'autenticacion', 'users', marcada('id')) === 53, `repetido: ${cuantos} y ${otra}`); await entrar('cliente@deliveo.example', clave);
    // Una liquidacion que mezcla lo ajeno y lo ficticio se recalcula solo con lo ajeno
    const { rows: [mezcla] } = await e.bases.pedidos.query(`INSERT INTO settlements (restaurant_id, week_start, ${CAMPOS}) SELECT $1, '2020-01-06', ${SUMAS_RESTAURANTE} FROM orders WHERE id = $2 OR id = (SELECT id FROM orders WHERE ${marcada('id')} AND status = 'delivered' AND restaurant_id = $1 LIMIT 1) RETURNING id, orders_count`, [local.id, mio.id]); comprobar(mezcla.orders_count === 2, 'mezcla');
    await e.bases.pedidos.query(`UPDATE orders SET settlement_id = $1 WHERE id = $3 OR id = (SELECT id FROM orders WHERE ${marcada('id')} AND status = 'delivered' AND restaurant_id = $2 AND settlement_id IS NULL ORDER BY delivered_at LIMIT 1)`, [mezcla.id, local.id, mio.id]); antes = await foto(e, ajenos);
    // Deshacer: no queda nada suyo, salvo las cuentas para entrar
    bien(await guion(e, 'demo', ['--deshacer'])); await igual('deshacer'); const { rows: [quedo] } = await e.bases.pedidos.query('SELECT orders_count, payout FROM settlements WHERE id = $1', [mezcla.id]); comprobar(quedo?.orders_count === 1 && quedo.payout === (await fila(e, mio.id)).restaurant_payout, `liquidacion: ${JSON.stringify(quedo)}`);
    for (const [parte, tablas] of Object.entries(NUESTRO)) for (const [tabla, cuales] of Object.entries(tablas)) comprobar(await contar(e, parte, tabla, cuales) === 0, `quedan filas en ${tabla}`);
    comprobar(await usos() === usosAntes && await contar(e, 'autenticacion', 'users', deAcceso('id')) === 6, 'usos de cupones o cuentas'); falla(await guion(e, 'reglas-demo'), /no hay actividad/);
    comprobar(fs.readdirSync(e.correos).length <= correos + 1 && (await contar(e, 'pedidos', 'pending_events', 'true')) === (await contar(e, 'pedidos', 'pending_events', 'order_id IN (SELECT id FROM orders)')), 'envia correos');
    falla(await guion(e, 'demo', ['--borrar']), /no conozco esa opción/); falla(await guion(e, 'demo', [], { clave: 'corta' }), /al menos 8/); falla(await guion(e, 'crear-cuenta-restaurante', ['--demo']), /demo\.js/);
    return [true, `${otra} pedidos y ${reglas.match(/(\d+) reglas/)[1]} reglas`];
  }],
  ['M2', 'Con las cuentas de demostracion se pide, se prepara, se entrega y se califica un pedido nuevo', async (e) => {
    if (!fs.existsSync(archivo(e))) { for (const r of restaurantes) await ponerCupones(e.bases.pedidos, r.cupones, await ponerRestaurante(e.bases.menu, r)); fs.writeFileSync(archivo(e), DE_ANTES); } // si se pide solo esta prueba
    bien(await guion(e, 'demo')); bien(await guion(e, 'demo', ['--cambiar-clave'], { entrada: 'no\n' })); bien(await guion(e, 'demo', ['--cambiar-clave'], { clave: CLAVE_DEMO, entrada: 'sí\n' }));
    const [cliente, reparto, cuenta] = await Promise.all(['cliente', 'repartidor', 'la-esquina-naranja'].map((n) => entrar(`${n}@deliveo.example`, CLAVE_DEMO))); const q = { local: como(cuenta), reparto: como(reparto) };
    const { rows: [producto] } = await e.bases.menu.query("SELECT p.*, p.price::float AS price FROM products p JOIN restaurants r ON r.id = p.restaurant_id WHERE r.name = 'La Esquina Naranja' AND p.name = 'Burger BBQ'");
    // El repartidor toma antes uno ficticio y lo entrega: no pide ningun PIN
    const { rows: listos } = await e.bases.pedidos.query(`SELECT id FROM orders WHERE status = 'ready' AND delivery_person_id IS NULL AND ${marcada('id')}`); comprobar(listos.length >= 2, `solo ${listos.length} disponibles`);
    ok(await q.reparto('POST', `/api/delivery/accept-order/${listos[0].id}`)); ok(await q.reparto('PATCH', `/api/delivery/mark-delivering/${listos[0].id}`, {})); ok(await q.reparto('PATCH', `/api/delivery/confirm-delivery/${listos[0].id}`, {}));
    const o = await pedirA(cliente, { producto }, { payment_method: 'card' }); ok(await pagar(cliente, o), 201); await llevarA(e, q, o, 'delivered'); comprobar((await fila(e, o.id)).status === 'delivered', 'no se entrego');
    ok(await como(cliente)('POST', `/api/orders/${o.id}/review`, { restaurant_rating: 5, courier_rating: 5, comment: 'Prueba' }), 201);
    // Quitar: la cuenta con un pedido hecho a mano se desactiva y el pedido se queda; las demas se borran
    const antes = JSON.stringify(await fila(e, o.id)); const dijo = bien(await guion(e, 'demo', ['--quitar'])); comprobar(/Desactivadas/.test(dijo) && JSON.stringify(await fila(e, o.id)) === antes, 'cambia el pedido hecho a mano');
    const { rows } = await e.bases.autenticacion.query(`SELECT email, is_active FROM users t WHERE ${deAcceso('id')} ORDER BY email`); comprobar(rows.map((r) => `${r.email} ${r.is_active}`).join() === 'cliente@deliveo.example false,repartidor@deliveo.example false', JSON.stringify(rows));
    ok(await T.pedir('POST', '/api/auth/login', { cuerpo: { email: 'cliente@deliveo.example', password: CLAVE_DEMO } }), 401);
    comprobar(/ya no sirven/.test(fs.readFileSync(archivo(e), 'utf8')) && fs.readFileSync(archivo(e), 'utf8').startsWith(DE_ANTES), 'archivo de cuentas'); bien(await guion(e, 'demo', [], { clave: CLAVE_DEMO })); await entrar('cliente@deliveo.example', CLAVE_DEMO); bien(await guion(e, 'reglas-demo'));
    return [true, 'ok'];
  }],
  ['M3', 'Nombrar un rol por la terminal: cierra las sesiones y nunca deja la plataforma sin administrador', async (e) => {
    const u = await T.crearUsuario(e, { email: `nombrar.${Date.now()}@prueba.test` }); const rol = async () => (await e.pool.query('SELECT role FROM users WHERE id=$1', [u.id])).rows[0].role;
    const { rows: admins } = await e.pool.query("UPDATE users SET is_active = false WHERE role = 'admin' AND is_active RETURNING id"); const nombrar = (...args) => guion(e, 'nombrar', args);
    try {
      for (const args of [[], [u.email], [u.email, 'jefe'], [u.email, 'constructor']]) falla(await nombrar(...args), /usa: node/); falla(await nombrar('nadie@prueba.test', 'admin'), /Regístrala antes/);
      const sesion = await entrar(u.email, T.CLAVE); ok(await como(sesion)('GET', '/api/admin/issues'), 403); bien(await nombrar(u.email.toUpperCase(), 'admin')); comprobar(await rol() === 'admin' && await contar(e, 'autenticacion', 'refresh_tokens', `user_id = '${u.id}' AND NOT is_revoked`) === 0, 'sesiones abiertas');
      ok(await como(await entrar(u.email, T.CLAVE))('GET', '/api/admin/issues')); falla(await nombrar(u.email, 'cliente'), /único administrador/); comprobar(/No se ha cambiado nada/.test(bien(await nombrar(u.email, 'admin'))), 'repetido');
      await e.pool.query('UPDATE users SET is_active = true WHERE id = ANY($1::uuid[])', [admins.map((a) => a.id)]); if (admins.length === 0) await T.crearUsuario(e, { role: 'admin' });
      bien(await nombrar(u.email, 'repartidor')); comprobar(await rol() === 'delivery', await rol()); const l = await T.crearLocal(e); falla(await nombrar(l.cuenta.email, 'admin'), /lleva un restaurante/);
    } finally { await e.pool.query('UPDATE users SET is_active = true WHERE id = ANY($1::uuid[])', [admins.map((a) => a.id)]); }
    return [true, 'ok'];
  }],
];

module.exports = { demostracion };
