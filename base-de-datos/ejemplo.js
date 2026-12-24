// Uso:  node base-de-datos/ejemplo.js
// Pone en una instalación nueva los cinco restaurantes de ejemplo.json, con sus horarios, menús y cupones.
// No crea cuentas ni pedidos. Si ya hay un restaurante o cupones, no cambia nada.
const C = require('./comun');
const { restaurantes, cupones } = require('./ejemplo.json');

/** Inserta un objeto cuyas claves son columnas. */
const insertar = async (cliente, tabla, fila) => {
  const columnas = Object.keys(fila);
  const { rows } = await cliente.query(
    `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES (${columnas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    Object.values(fila)
  );
  return rows[0].id;
};

const ponerHorarios = async (menu, restaurant_id, horarios) => {
  for (const { dias, abre, cierra } of horarios) {
    for (const day_of_week of dias) await insertar(menu, 'restaurant_hours', { restaurant_id, day_of_week, opens: abre, closes: cierra });
  }
};

/** Crea un restaurante con su menú. Devuelve su id. */
const ponerRestaurante = async (menu, { horarios, categorias, cupones: _, ...ficha }) => {
  const restaurant_id = await insertar(menu, 'restaurants', ficha);
  await ponerHorarios(menu, restaurant_id, horarios);
  for (const [i, { productos, ...categoria }] of categorias.entries()) {
    const category_id = await insertar(menu, 'categories', { ...categoria, restaurant_id, display_order: i + 1 });
    for (const { extras, ...producto } of productos) {
      const product_id = await insertar(menu, 'products', { ...producto, restaurant_id, category_id });
      for (const extra of extras) await insertar(menu, 'product_extras', { ...extra, product_id });
    }
  }
  return restaurant_id;
};

/** Sin restaurante, el cupón es de la plataforma. */
const ponerCupones = async (pedidos, lista, restaurant_id = null) => {
  for (const cupon of lista) await insertar(pedidos, 'coupons', { ...cupon, restaurant_id });
};

async function principal() {
  const menu = await C.conectar(C.urlDeParte('menu'));
  const pedidos = await C.conectar(C.urlDeParte('pedidos'));
  try {
    const hay = async (cliente, tabla) => (await cliente.query(`SELECT 1 FROM ${tabla} LIMIT 1`)).rows.length > 0;
    if (await hay(menu, 'restaurants') || await hay(pedidos, 'coupons')) throw new Error('ya hay un restaurante o cupones. No se ha cambiado nada');

    // Las dos bases se confirman al final: si algo falla, ninguna queda a medias
    await menu.query('BEGIN');
    await pedidos.query('BEGIN');
    for (const restaurante of restaurantes) await ponerCupones(pedidos, restaurante.cupones, await ponerRestaurante(menu, restaurante));
    await ponerCupones(pedidos, cupones);
    await menu.query('COMMIT');
    await pedidos.query('COMMIT');
    for (const { name, cuisine, categorias } of restaurantes) {
      console.log(`${name} (${cuisine}): ${categorias.length} categorías y ${categorias.flatMap((c) => c.productos).length} productos`);
    }
  } finally { await Promise.all([menu.end(), pedidos.end()]); }
}

module.exports = { ponerRestaurante, ponerHorarios, ponerCupones };
if (require.main === module) principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
