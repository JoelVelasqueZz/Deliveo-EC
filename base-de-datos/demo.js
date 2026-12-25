// Uso:  node base-de-datos/demo.js                  -> cuentas para probar cada rol y tres meses de actividad. Repetirlo la renueva
//       node base-de-datos/demo.js --deshacer       -> borra la actividad y las personas ficticias
//       node base-de-datos/demo.js --quitar         -> además, borra las cuentas de prueba que creó este guion
//       node base-de-datos/demo.js --cambiar-clave  -> otra contraseña para las cuentas de prueba que creó este guion
// Necesita los restaurantes de base-de-datos/ejemplo.js. Se puede usar con los servicios encendidos y no envía ningún correo.
// No toca ninguna cuenta ni pedido que no haya creado: antes de guardar compara lo demás y, si algo cambió, no guarda nada.
// La contraseña es CLAVE_DEMO. Si no se da, inventa una y la añade al final de cuentas-demo.txt, que Git no sube.
process.env.TZ = 'America/Guayaquil';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const C = require('./comun');
const { restaurantes: CONOCIDOS } = require('./ejemplo.json');
const { ACCESOS, correoDelLocal } = require('./demostracion/personas');
const G = require('./demostracion/generar');
const N = require('./demostracion/nuestro');
const { comprobarReglas } = require('./reglas-demo');
const bcrypt = require(path.join(C.RAIZ, 'backend/ms1-autenticacion/node_modules/bcrypt'));

const ARCHIVO = process.env.CUENTAS_DEMO || path.join(C.RAIZ, 'cuentas-demo.txt');
const YO = process.env.COMANDO_DEMO || 'node base-de-datos/demo.js'; // con Docker el comando es otro
const CLAVE_DE_DOCKER = 'Deliveo-Demo-2026'; // pública: está en compose.yaml y en el README
const ROLES = { customer: 'Cliente', delivery: 'Repartidor', admin: 'Administrador', restaurant: 'Restaurante' };

// ---------- La contraseña y su archivo, al que solo se le añade ----------
const SIN_PARECIDAS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
const inventarClave = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => SIN_PARECIDAS[crypto.randomInt(SIN_PARECIDAS.length)]).join('')).join('-');
const anotar = (texto) => {
  const antes = fs.existsSync(ARCHIVO) ? fs.readFileSync(ARCHIVO, 'utf8') : 'Cuentas de prueba de Deliveo EC. Este archivo no se sube a Git.\n';
  fs.appendFileSync(ARCHIVO, `${fs.existsSync(ARCHIVO) ? (antes.endsWith('\n') || !antes ? '\n' : '\n\n') : `${antes}\n`}${texto}\n`);
};
let anotada = false;
const ahoraMismo = () => new Date().toLocaleString('es-EC', { dateStyle: 'long', timeStyle: 'short', timeZone: C.ZONA });
const listaDe = (cuentas) => cuentas.map((c) => `  ${ROLES[c.role].padEnd(14)} ${c.email}`).join('\n');
/** La contraseña para esas cuentas. Devuelve su huella y cómo decir dónde está. */
const clavePara = async (cuentas, motivo) => {
  const dada = process.env.CLAVE_DEMO;
  const clave = dada ?? inventarClave();
  if (!dada) { anotar(`--- ${motivo} el ${ahoraMismo()} ---\nContraseña: ${clave}\nSirve para:\n${listaDe(cuentas)}`); anotada = true; }
  return { hash: await bcrypt.hash(clave, 10), donde: dada ? `La contraseña ${dada === CLAVE_DE_DOCKER ? `es ${dada}` : 'es la que pusiste en CLAVE_DEMO'}.` : `La contraseña está al final de ${path.basename(ARCHIVO)}.` };
};

// ---------- Las cuatro bases, en una transacción cada una ----------
const enTransaccion = async (tarea) => {
  const clientes = {};
  try {
    for (const parte of C.PARTES) clientes[parte] = await C.conectar(C.urlDeParte(parte));
    // Dos ejecuciones a la vez se estorbarían: la segunda se detiene
    const { rows: [{ libre }] } = await clientes.pedidos.query("SELECT pg_try_advisory_lock(hashtext('deliveo demo')) AS libre");
    if (!libre) throw new Error('ya se está ejecutando en otra ventana');
    for (const parte of C.PARTES) await clientes[parte].query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const resultado = await tarea(clientes);
    for (const parte of ['autenticacion', 'menu', 'pagos', 'pedidos']) await clientes[parte].query('COMMIT');
    return resultado;
  } catch (error) {
    // La contraseña se anota antes de guardar, para no perderla nunca. Si al final no se guardó, también se anota
    if (anotada) anotar('(No se llegó a guardar: la contraseña de arriba no sirve.)');
    throw error;
  } finally { await Promise.all(Object.values(clientes).map((c) => c.end())); } // cerrar sin confirmar lo deshace
};
const comprobarAjeno = (antes, despues) => {
  const distintas = N.diferencias(antes, despues);
  if (distintas.length > 0) throw new Error(`cambiaría datos que no son de la demostración (${distintas.join(', ')}). No se ha guardado nada`);
};

// ---------- Las cuentas para entrar ----------
/** Crea las que falten. Una que ya existía y no es de este guion no se toca ni recibe actividad. */
const prepararCuentas = async (autenticacion, locales, desde) => {
  const { rows: hay } = await autenticacion.query('SELECT id, email, role, restaurant_id, is_active FROM users');
  const queremos = [
    ...Object.entries(ACCESOS).map(([clave, a]) => ({ clave, email: a.correo, name: a.nombre, role: a.rol, restaurant_id: null })),
    ...locales.map((r) => ({ clave: r.id, email: correoDelLocal(r.name), name: r.name, role: 'restaurant', restaurant_id: r.id })),
  ];
  const accesos = { locales: {} };
  const nuevas = []; const ajenas = []; const volver = [];
  for (const c of queremos) {
    const suya = hay.find((u) => u.email === c.email) ?? (c.restaurant_id && hay.find((u) => u.restaurant_id === c.restaurant_id));
    if (suya && (!suya.id.endsWith(G.MARCA_ACCESO) || suya.role !== c.role || suya.restaurant_id !== c.restaurant_id)) { ajenas.push(suya); continue; }
    const id = suya?.id ?? G.nuevoId(G.MARCA_ACCESO);
    if (!suya) nuevas.push({ ...c, id }); else if (!suya.is_active) volver.push({ ...c, id });
    if (c.restaurant_id) accesos.locales[c.restaurant_id] = { id }; else accesos[c.clave] = { id };
  }
  const conClave = [...nuevas, ...volver];
  const clave = conClave.length > 0 ? await clavePara(conClave, 'Creadas') : null;
  await N.insertar(autenticacion, 'users', nuevas.map(({ clave: _, ...c }, i) => ({ ...c, password_hash: clave.hash, has_password: true, phone: c.role === 'admin' ? null : `09000${11111 + i * 137}`, is_active: true, created_at: desde - (30 - i) * G.HORA })));
  for (const c of volver) await autenticacion.query('UPDATE users SET is_active = true, password_hash = $2, has_password = true WHERE id = $1', [c.id, clave.hash]);
  return { accesos, conClave, ajenas, clave };
};

// ---------- Lo que se necesita saber del menú ----------
const leerLocales = async (menu) => {
  const numeros = (fila, columnas) => ({ ...fila, ...Object.fromEntries(columnas.map((c) => [c, Number(fila[c])])) });
  const { rows } = await menu.query("SELECT * FROM restaurants WHERE status = 'active' AND name = ANY($1) ORDER BY name", [CONOCIDOS.map((r) => r.name)]);
  const { rows: horas } = await menu.query('SELECT restaurant_id, day_of_week, opens, closes FROM restaurant_hours');
  const { rows: productos } = await menu.query('SELECT p.*, c.name AS categoria FROM products p JOIN categories c ON c.id = p.category_id WHERE p.is_available AND c.is_active ORDER BY c.display_order, p.name');
  const { rows: extras } = await menu.query('SELECT id, product_id, name, price FROM product_extras WHERE is_available ORDER BY name');
  return rows.map((r) => ({
    ...numeros(r, ['delivery_fee', 'min_order', 'tax_rate', 'commission_rate']),
    horas: horas.filter((h) => h.restaurant_id === r.id),
    productos: productos.filter((p) => p.restaurant_id === r.id).map((p) => ({ ...numeros(p, ['price']), extras: extras.filter((x) => x.product_id === p.id).map((x) => numeros(x, ['price'])) })),
  })).filter((r) => r.horas.length > 0 && r.productos.length > 0);
};

// ---------- Crear, o renovar ----------
const crear = async (clientes, { semilla, ahora }) => {
  const { autenticacion, menu, pedidos, pagos } = clientes;
  const locales = await leerLocales(menu);
  if (locales.length === 0) throw new Error('no están los restaurantes de ejemplo. Ponlos antes con: node base-de-datos/ejemplo.js');
  const cuentasSuyas = { autenticacion: { users: N.deAcceso('t.id') } };
  const antes = await N.huella(clientes, cuentasSuyas);
  await N.borrarActividad(clientes);
  const inicio = G.inicioDelDia(ahora - G.SEMANAS * 7 * G.DIA);
  const cuentas = await prepararCuentas(autenticacion, locales, inicio);

  // Una semana con pedidos entregados de verdad la liquida la app: ahí no se añade nada
  const { rows: ocupadas } = await pedidos.query(`SELECT restaurant_id, DATE_TRUNC('week', delivered_at)::date::text AS semana FROM orders
    WHERE status = 'delivered' AND delivered_at < DATE_TRUNC('week', LOCALTIMESTAMP) UNION SELECT restaurant_id, week_start::text FROM settlements`);
  const { rows: cupones } = await pedidos.query('SELECT * FROM coupons WHERE active AND user_id IS NULL ORDER BY code');
  const filas = G.generar({
    ahora, semilla, restaurantes: locales, cupones, accesos: cuentas.accesos, ocupadas: new Set(ocupadas.map((o) => `${o.restaurant_id}|${o.semana}`)),
    clave: await bcrypt.hash(crypto.randomBytes(32).toString('base64'), 10), // nadie la sabe: las personas ficticias no pueden entrar
  });

  // Las cuentas para entrar pueden tener ya una dirección, un favorito o una tarjeta de antes
  const quitarRepetidas = async (cliente, tabla, clave, principal) => {
    const { rows } = await cliente.query(`SELECT * FROM ${tabla} WHERE user_id = ANY($1::uuid[])`, [[...new Set(filas[tabla].map((f) => f.user_id))]]);
    filas[tabla] = filas[tabla].filter((f) => !rows.some((r) => r.user_id === f.user_id && r[clave] === f[clave]));
    if (principal) filas[tabla].forEach((f) => { if (rows.some((r) => r.user_id === f.user_id && r.is_default)) f.is_default = false; });
  };
  await quitarRepetidas(pedidos, 'addresses', 'street', true);
  await quitarRepetidas(menu, 'favorites', 'product_id');
  await quitarRepetidas(pagos, 'saved_cards', 'last_four_digits', true);

  const semanas = (await N.sumarSemanas(pedidos, filas.orders, ahora)).map((s) => ({ id: G.nuevoId(), ...s }));
  const ultimas = [...new Set(semanas.map((s) => s.week_start))].slice(-2);
  semanas.forEach((s, i) => {
    const cerrada = new Date(`${s.week_start}T00:07:00-05:00`).getTime() + 7 * G.DIA;
    // La última siempre está por pagar, y de la anterior, algún restaurante
    const pagada = cerrada + (30 + (i % 5) * 5) * G.HORA;
    const espera = s.week_start === ultimas[1] || (s.week_start === ultimas[0] && i % 3 === 0) || pagada > ahora;
    Object.assign(s, { created_at: Math.min(cerrada, ahora), status: espera ? 'pending' : 'paid', paid_at: espera ? null : pagada, paid_by: espera ? null : cuentas.accesos.admin?.id ?? null });
    filas.orders.filter((o) => o.status === 'delivered' && o.restaurant_id === s.restaurant_id && G.semanaDe(o.delivered_at) === s.week_start).forEach((o) => { o.settlement_id = s.id; });
  });
  await N.insertar(autenticacion, 'users', filas.users);
  await N.insertar(menu, 'favorites', filas.favorites);
  await N.insertar(pedidos, 'settlements', semanas);
  for (const tabla of ['addresses', 'coupons', 'courier_cash_receipts', 'orders', 'order_items', 'order_item_extras', 'order_status_history', 'coupon_usage', 'notifications', 'reviews', 'review_products', 'order_issues']) await N.insertar(pedidos, tabla, filas[tabla]);
  for (const tabla of ['payments', 'saved_cards']) await N.insertar(pagos, tabla, filas[tabla]);
  await pedidos.query(`UPDATE coupons c SET current_uses = c.current_uses + u.veces
    FROM (SELECT t.coupon_id, COUNT(*)::int AS veces FROM coupon_usage t WHERE ${N.NUESTRO.pedidos.coupon_usage} GROUP BY t.coupon_id) u WHERE c.id = u.coupon_id`);
  for (const id of [cuentas.accesos.cliente, cuentas.accesos.repartidor].filter(Boolean).map((c) => c.id)) {
    await autenticacion.query('UPDATE users SET last_login = $2 WHERE id = $1 AND last_login IS NULL', [id, G.instante(ahora - 2 * G.HORA)]);
  }

  comprobarAjeno(antes, await N.huella(clientes, cuentasSuyas, antes));
  const malas = (await comprobarReglas(clientes, { ahora })).filter((r) => r.fallos.length > 0);
  if (malas.length > 0) throw new Error(`los datos no cumplen ${malas.length} regla(s) y no se ha guardado nada:\n${malas.map((r) => `  - ${r.regla}: ${r.fallos.slice(0, 3).join('; ')}`).join('\n')}\nVuelve a ejecutarlo: cada vez salen datos distintos`);
  return { ...cuentas, filas, locales, semanas };
};

// ---------- Quitar las cuentas ----------
const quitarCuentas = async (clientes) => {
  const { autenticacion, pedidos, menu, pagos } = clientes;
  const { rows: cuentas } = await autenticacion.query(`SELECT id, email, role FROM users t WHERE ${N.deAcceso('t.id')} ORDER BY role, email`);
  const { rows } = await pedidos.query('SELECT DISTINCT UNNEST(ARRAY[user_id, delivery_person_id]) AS id FROM orders WHERE user_id = ANY($1::uuid[]) OR delivery_person_id = ANY($1::uuid[])', [cuentas.map((c) => c.id)]);
  const conPedidos = cuentas.filter((c) => rows.some((r) => r.id === c.id));
  const borradas = cuentas.filter((c) => !conPedidos.includes(c));
  const ids = [borradas.map((c) => c.id)];
  await autenticacion.query('DELETE FROM users WHERE id = ANY($1::uuid[])', ids); // con ella se van sus sesiones
  await menu.query('DELETE FROM favorites WHERE user_id = ANY($1::uuid[])', ids);
  await pagos.query('DELETE FROM saved_cards WHERE user_id = ANY($1::uuid[])', ids);
  for (const tabla of ['notifications', 'addresses']) await pedidos.query(`DELETE FROM ${tabla} WHERE user_id = ANY($1::uuid[])`, ids);
  await pedidos.query('DELETE FROM courier_locations WHERE courier_id = ANY($1::uuid[])', ids);
  for (const { id } of conPedidos) {
    await autenticacion.query('UPDATE users SET is_active = false WHERE id = $1', [id]);
    await autenticacion.query('DELETE FROM refresh_tokens WHERE user_id = $1', [id]);
  }
  return { borradas, conPedidos };
};

async function principal() {
  const orden = process.argv[2];
  if (process.argv.length > 3 || (orden && !['--deshacer', '--quitar', '--cambiar-clave'].includes(orden))) throw new Error('no conozco esa opción. Usa --deshacer, --quitar, --cambiar-clave o ninguna');
  if (process.env.CLAVE_DEMO !== undefined && process.env.CLAVE_DEMO.length < 8) throw new Error('CLAVE_DEMO debe tener al menos 8 caracteres');

  if (orden === '--cambiar-clave') {
    await enTransaccion(async ({ autenticacion }) => {
      const { rows: cuentas } = await autenticacion.query(`SELECT id, email, role FROM users t WHERE ${N.deAcceso('t.id')} ORDER BY role, email`);
      if (cuentas.length === 0) throw new Error('no hay cuentas de demostración creadas por este guion');
      console.log(`Cambiaría la contraseña de estas cuentas y cerraría sus sesiones:\n${listaDe(cuentas)}`);
      if (!/^s[ií]$/i.test(await C.preguntar('¿Continuar? Escribe sí: '))) { console.log('No se ha cambiado nada.'); return; }
      const clave = await clavePara(cuentas, 'Contraseña cambiada');
      await autenticacion.query('UPDATE users SET password_hash = $2, has_password = true WHERE id = ANY($1::uuid[])', [cuentas.map((c) => c.id), clave.hash]);
      await autenticacion.query('DELETE FROM refresh_tokens WHERE user_id = ANY($1::uuid[])', [cuentas.map((c) => c.id)]);
      console.log(`Contraseña cambiada. ${clave.donde}`);
    });
    return;
  }

  if (orden) {
    const quitar = orden === '--quitar';
    const suyas = N.deAcceso('t.user_id');
    const r = await enTransaccion(async (clientes) => {
      // Al quitar, también se va lo que esas cuentas guardaron: favoritos, tarjetas, direcciones, avisos y sesiones
      const tambien = !quitar ? {} : {
        autenticacion: { users: N.deAcceso('t.id'), refresh_tokens: suyas, password_reset_tokens: suyas, two_factor_codes: suyas },
        menu: { favorites: suyas }, pagos: { saved_cards: suyas }, pedidos: { notifications: suyas, addresses: suyas, courier_locations: N.deAcceso('t.courier_id') },
      };
      const antes = await N.huella(clientes, tambien);
      await N.borrarActividad(clientes);
      const cuentas = quitar ? await quitarCuentas(clientes) : null;
      comprobarAjeno(antes, await N.huella(clientes, tambien, antes));
      return cuentas;
    });
    console.log('Actividad de ejemplo borrada. Tus cuentas y tus pedidos siguen igual.');
    if (!quitar) { console.log('Las cuentas para entrar se conservan. Para borrarlas también: ' + YO + ' --quitar'); return; }
    if (r.borradas.length > 0) console.log(`Cuentas borradas:\n${listaDe(r.borradas)}`);
    if (r.conPedidos.length > 0) console.log(`Desactivadas en vez de borradas, porque tienen pedidos hechos a mano:\n${listaDe(r.conPedidos)}`);
    if (fs.existsSync(ARCHIVO) && r.borradas.length + r.conPedidos.length > 0) anotar(`--- Quitadas el ${ahoraMismo()}: estas cuentas ya no sirven ---\n${listaDe([...r.borradas, ...r.conPedidos])}`);
    return;
  }

  const semilla = Number(process.env.SEMILLA_DEMO) || crypto.randomInt(1, 2 ** 31);
  const r = await enTransaccion((clientes) => crear(clientes, { semilla, ahora: Date.now() }));
  const cuenta = (estados) => r.filas.orders.filter((o) => estados.includes(o.status)).length;
  console.log(`Listo: ${r.filas.orders.length} pedidos en ${r.locales.length} restaurantes desde el ${new Date(G.inicioDelDia(Date.now() - G.SEMANAS * 7 * G.DIA)).toLocaleDateString('es-EC', { dateStyle: 'long' })}.
  ${cuenta(['delivered'])} entregados, ${cuenta(['cancelled'])} cancelados, ${cuenta(['scheduled'])} programados y ${cuenta(['pending', 'preparing', 'ready', 'delivering'])} en curso
  ${r.filas.reviews.length} reseñas, ${r.filas.order_issues.length} reclamos y ${r.semanas.length} liquidaciones semanales
  ${r.filas.users.filter((u) => u.role === 'customer').length} clientes y ${r.filas.users.filter((u) => u.role === 'delivery').length} repartidores ficticios, que no pueden iniciar sesión`);
  if (r.conClave.length > 0) console.log(`\nCuentas nuevas para entrar:\n${listaDe(r.conClave)}\n${r.clave.donde}`);
  else console.log('\nLas cuentas para entrar ya existían y conservan su contraseña.');
  if (r.ajenas.length > 0) console.log(`\nYa existían y no son de este guion: conservan su contraseña y no reciben actividad.\n${listaDe(r.ajenas)}`);
  console.log(`\nLos pedidos en curso envejecen: para renovarlos, repite ${YO}`);
}

module.exports = { crear, enTransaccion };
if (require.main === module) principal().catch((error) => { console.error('Error:', error.message); process.exitCode = 1; }).finally(C.dejarDePreguntar);
