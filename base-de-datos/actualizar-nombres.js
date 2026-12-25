// Uso:  node base-de-datos/actualizar-nombres.js              -> pone los nombres nuevos en las bases
//       node base-de-datos/actualizar-nombres.js --deshacer   -> vuelve a los anteriores
// Las imágenes del menú cambiaron de carpeta y de nombre, y la base guarda su ruta.
// Solo cambia las rutas de esta lista: las que hayas puesto tú se quedan igual. Se puede repetir.
const C = require('./comun');

const IMAGENES = [
  ['/assets/burguer.png', '/imagenes/categorias/hamburguesas.webp'],
  ['/assets/pizza.png', '/imagenes/categorias/pizzas.webp'],
  ['/assets/pollo.png', '/imagenes/categorias/pollo-frito.webp'],
  ['/assets/bebidas.png', '/imagenes/categorias/bebidas.webp'],
  ['/assets/postres.png', '/imagenes/categorias/postres.webp'],
  ['/assets/productos/alitas_picantes.png', '/imagenes/productos/alitas-picantes.webp'],
  ['/assets/productos/bucket_individual.png', '/imagenes/productos/bucket-individual.webp'],
  ['/assets/productos/buger_vegetariana.png', '/imagenes/productos/hamburguesa-vegetariana.webp'],
  ['/assets/productos/burger_bbq.png', '/imagenes/productos/hamburguesa-bbq.webp'],
  ['/assets/productos/burger_clasica.png', '/imagenes/productos/hamburguesa-clasica.webp'],
  ['/assets/productos/burger_doble.png', '/imagenes/productos/hamburguesa-doble.webp'],
  ['/assets/productos/cocacola.png', '/imagenes/productos/coca-cola.webp'],
  ['/assets/productos/hawaiana.png', '/imagenes/productos/pizza-hawaiana.webp'],
  ['/assets/productos/limonada.png', '/imagenes/productos/limonada.webp'],
  ['/assets/productos/mineral.png', '/imagenes/productos/agua-mineral.webp'],
  ['/assets/productos/naranja.png', '/imagenes/productos/jugo-naranja.webp'],
  ['/assets/productos/nuggets.png', '/imagenes/productos/nuggets.webp'],
  ['/assets/productos/pizza_margarita.png', '/imagenes/productos/pizza-margarita.webp'],
  ['/assets/productos/pizza_pepperoni.png', '/imagenes/productos/pizza-pepperoni.webp'],
  ['/assets/productos/pizza_quesos.png', '/imagenes/productos/pizza-cuatro-quesos.webp'],
  ['/assets/productos/pollo_combo_familiar.png', '/imagenes/productos/combo-familiar.webp'],
  ['/assets/productos/vainilla.png', '/imagenes/productos/helado-vainilla.webp'],
];

// La explicación guardada en la columna orders.payment_status nombra al servicio de pagos.
const nota = (servicio) => `Copia del resultado del cobro para no consultar a ${servicio}. El detalle está en deliveo_pagos.payments`;
const NOTAS = [nota('payment-service'), nota('ms4-pagos')];

async function enTransaccion(parte, hacer) {
  const cliente = await C.conectar(C.urlDeParte(parte));
  try {
    await cliente.query('BEGIN');
    const resultado = await hacer(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } finally { await cliente.end(); }
}

async function principal() {
  const deshacer = process.argv.includes('--deshacer');
  const sentido = (par) => (deshacer ? [...par].reverse() : par);
  const pares = IMAGENES.map(sentido);
  const listas = [pares.map(([de]) => de), pares.map(([, a]) => a)];

  const cambios = await enTransaccion('menu', async (cliente) => {
    const total = {};
    for (const tabla of ['categories', 'products']) {
      const { rowCount } = await cliente.query(
        `UPDATE ${tabla} t SET image_url = n.nueva
         FROM unnest($1::text[], $2::text[]) AS n(vieja, nueva) WHERE t.image_url = n.vieja`, listas
      );
      total[tabla] = rowCount;
    }
    return total;
  });

  const [notaVieja, notaNueva] = sentido(NOTAS);
  await enTransaccion('pedidos', async (cliente) => {
    const { rows } = await cliente.query(
      `SELECT col_description(attrelid, attnum) AS texto FROM pg_attribute
       WHERE attrelid = 'orders'::regclass AND attname = 'payment_status'`
    );
    if (rows[0].texto === notaVieja) await cliente.query(`COMMENT ON COLUMN orders.payment_status IS '${notaNueva}'`);
  });
  console.log(`Imágenes actualizadas: ${cambios.categories} categorías y ${cambios.products} productos.`);
}

module.exports = { IMAGENES, NOTAS };
if (require.main === module) principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
