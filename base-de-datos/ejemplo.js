// Uso:  node base-de-datos/ejemplo.js
// Pone en una instalación nueva un restaurante con el menú y los cupones de ejemplo.json.
// No crea cuentas ni pedidos. Si ya hay un restaurante o cupones, no cambia nada.
const C = require('./comun');
const { restaurante, categorias, cupones } = require('./ejemplo.json');

/** Inserta un objeto cuyas claves son columnas. */
const insertar = async (cliente, tabla, fila) => {
  const columnas = Object.keys(fila);
  const { rows } = await cliente.query(
    `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES (${columnas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    Object.values(fila)
  );
  return rows[0].id;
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
    const restaurant_id = await insertar(menu, 'restaurants', { name: restaurante });
    let total = 0;
    for (const [i, { productos, ...categoria }] of categorias.entries()) {
      const category_id = await insertar(menu, 'categories', { ...categoria, restaurant_id, display_order: i + 1 });
      for (const { extras, ...producto } of productos) {
        const product_id = await insertar(menu, 'products', { ...producto, restaurant_id, category_id });
        for (const extra of extras) await insertar(menu, 'product_extras', { ...extra, product_id });
        total++;
      }
    }
    for (const cupon of cupones) await insertar(pedidos, 'coupons', { ...cupon, restaurant_id });
    await menu.query('COMMIT');
    await pedidos.query('COMMIT');
    console.log(`"${restaurante}": ${categorias.length} categorías, ${total} productos y ${cupones.length} cupones.`);
  } finally { await Promise.all([menu.end(), pedidos.end()]); }
}

principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
