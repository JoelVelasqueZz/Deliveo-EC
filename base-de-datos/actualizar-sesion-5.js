// Uso:  node base-de-datos/actualizar-sesion-5.js
// Pasa una instalación anterior a la plataforma con varios restaurantes (sesión 5). Apaga antes los servicios.
//  - Aplica cambios/05-varios-restaurantes en las cuatro bases: solo añade columnas y tablas.
//  - El menú que había pasa a ser el primer restaurante, con el nombre y el horario de ejemplo.json.
//  - Añade los demás restaurantes de ejemplo y convierte PRIMERA20 en un cupón de la plataforma.
// Antes de guardar compara lo que ya existía, fila por fila: si algo más cambió, no guarda nada. Se puede repetir.
const crypto = require('crypto');
const C = require('./comun');
const { ponerRestaurante, ponerHorarios, ponerCupones } = require('./ejemplo');
const { restaurantes } = require('./ejemplo.json');

const CAMBIO = '05-varios-restaurantes';
const NOMBRE_PROVISIONAL = 'Restaurante principal';
const CUPON_DE_PLATAFORMA = 'PRIMERA20';
// Una columna que solo existe si el cambio ya se aplicó en esa base
const SENAL = { autenticacion: ['users', 'restaurant_id'], menu: ['restaurants', 'status'], pedidos: ['orders', 'fulfillment'], pagos: ['payments', 'kind'] };

const yaAplicado = async (cliente, parte) => (await cliente.query(
  "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2", SENAL[parte])).rows.length > 0;

const columnasDe = async (cliente) => {
  const { rows } = await cliente.query(
    `SELECT c.table_name AS tabla, array_agg(c.column_name::text ORDER BY c.ordinal_position) AS columnas
     FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
     WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' GROUP BY c.table_name ORDER BY c.table_name`);
  return Object.fromEntries(rows.map((r) => [r.tabla, r.columnas]));
};

/** Todas las filas de las tablas dadas, como texto y por su clave. */
const foto = async (cliente, columnas) => {
  const tablas = {};
  for (const [tabla, lista] of Object.entries(columnas)) {
    const { rows } = await cliente.query(`SELECT ${lista.map((c) => `"${c}"::text`).join(', ')} FROM ${tabla}`);
    tablas[tabla] = new Map(rows.map((f) => [f.id, f]));
  }
  return tablas;
};

/** Qué cambió en lo que ya existía. Lo añadido no cuenta. */
const diferencias = (antes, despues, permitido) => {
  const lista = [];
  for (const [tabla, filas] of Object.entries(antes)) {
    for (const [id, fila] of filas) {
      const nueva = despues[tabla].get(id);
      if (!nueva) { lista.push(`${tabla} ${id}: desapareció`); continue; }
      for (const c of Object.keys(fila)) if (nueva[c] !== fila[c] && !permitido(tabla, fila, c)) lista.push(`${tabla} ${id}: ${c} era ${fila[c]} y es ${nueva[c]}`);
    }
  }
  return lista;
};
const huella = (tablas) => crypto.createHash('sha256').update(JSON.stringify(
  Object.entries(tablas).map(([t, f]) => [t, [...f.values()].sort((a, b) => (a.id < b.id ? -1 : 1))]))).digest('hex').slice(0, 12);

/** El menú que ya había toma los datos del primer restaurante. Los demás se añaden si no están. */
async function datosDeMenu(menu) {
  const { rows: [primero] } = await menu.query('SELECT id, name FROM restaurants ORDER BY created_at, id LIMIT 1');
  if (!primero) return; // instalación sin datos: los pone ejemplo.js
  const [{ name, description, cuisine, image_url, address, city, prep_minutes, horarios }, ...otros] = restaurantes;
  await menu.query(
    `UPDATE restaurants SET name = CASE WHEN name = $2 THEN $3 ELSE name END, description = $4, cuisine = $5, image_url = $6,
            address = $7, city = $8, prep_minutes = $9 WHERE id = $1`,
    [primero.id, NOMBRE_PROVISIONAL, name, description, cuisine, image_url, address, city, prep_minutes]);
  await ponerHorarios(menu, primero.id, horarios);
  for (const restaurante of otros) {
    const { rows } = await menu.query('SELECT 1 FROM restaurants WHERE lower(name) = lower($1)', [restaurante.name]);
    if (rows.length === 0) await ponerRestaurante(menu, restaurante);
  }
}

async function datosDePedidos(menu, pedidos) {
  const { rows } = await menu.query('SELECT id, name FROM restaurants');
  if (rows.length === 0) return;
  // Sin los disparadores: poner el nombre del restaurante no cuenta como un cambio del pedido
  await pedidos.query('ALTER TABLE orders DISABLE TRIGGER USER');
  for (const { id, name } of rows) await pedidos.query('UPDATE orders SET restaurant_name = $2 WHERE restaurant_id = $1', [id, name]);
  await pedidos.query('ALTER TABLE orders ENABLE TRIGGER USER');
  await pedidos.query('UPDATE coupons SET restaurant_id = NULL WHERE code = $1', [CUPON_DE_PLATAFORMA]);
  for (const { name, cupones } of restaurantes.slice(1)) {
    const { id } = rows.find((r) => r.name.toLowerCase() === name.toLowerCase());
    const { rows: hay } = await pedidos.query('SELECT code FROM coupons WHERE code = ANY($1)', [cupones.map((c) => c.code)]);
    await ponerCupones(pedidos, cupones.filter((c) => !hay.some((h) => h.code === c.code)), id);
  }
}

const PERMITIDO = {
  menu: (tabla, fila, c) => tabla === 'restaurants' && (c === 'updated_at' || (c === 'name' && fila.name === NOMBRE_PROVISIONAL)),
  pedidos: (tabla, fila, c) => tabla === 'coupons' && c === 'restaurant_id' && fila.code === CUPON_DE_PLATAFORMA,
};

async function principal() {
  const bases = {};
  try {
    for (const parte of C.PARTES) bases[parte] = await C.conectar(C.urlDeParte(parte));
    const resumen = [];
    // Las cuatro se guardan al final. Si se cortara justo entonces, repetir el comando completa las que falten.
    for (const parte of ['autenticacion', 'pagos', 'menu', 'pedidos']) {
      const cliente = bases[parte];
      if (await yaAplicado(cliente, parte)) { resumen.push({ base: C.nombreBase(parte), resultado: 'ya estaba actualizada' }); continue; }
      await cliente.query('BEGIN');
      const columnas = await columnasDe(cliente);
      const antes = await foto(cliente, columnas);
      await cliente.query(C.leerCambio(CAMBIO, parte));
      if (parte === 'menu') await datosDeMenu(cliente);
      if (parte === 'pedidos') await datosDePedidos(bases.menu, cliente);
      const problemas = diferencias(antes, await foto(cliente, columnas), PERMITIDO[parte] || (() => false));
      if (problemas.length) throw new Error(`${C.nombreBase(parte)} cambió algo que no debía:\n  ${problemas.slice(0, 10).join('\n  ')}`);
      resumen.push({ base: C.nombreBase(parte), resultado: 'actualizada', 'filas de antes': Object.values(antes).reduce((n, f) => n + f.size, 0), 'huella de antes': huella(antes) });
    }
    for (const parte of ['autenticacion', 'pagos', 'menu', 'pedidos']) await bases[parte].query('COMMIT');
    console.table(resumen);
    console.log('Listo. Lo que ya existía sigue igual.');
  } finally {
    // Cerrar una conexión con una transacción abierta la deshace
    await Promise.all(Object.values(bases).map((c) => c.end()));
  }
}

principal().catch((error) => { console.error('Error:', error.message, '\nNo se ha guardado nada.'); process.exit(1); });
