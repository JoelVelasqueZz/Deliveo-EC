// Uso:  node base-de-datos/actualizar-nombres.js              -> pone los nombres nuevos en las bases
//       node base-de-datos/actualizar-nombres.js --deshacer   -> vuelve a los anteriores
// Las imágenes del menú cambiaron de carpeta y de nombre, y la base guarda su ruta.
// Solo cambia las rutas de esta lista: las que hayas puesto tú se quedan igual. Se puede repetir.
const C = require('./comun');

const IMAGENES = [
  ['/assets/burguer.png', '/imagenes/categorias/hamburguesas.png'],
  ['/assets/pizza.png', '/imagenes/categorias/pizzas.png'],
  ['/assets/pollo.png', '/imagenes/categorias/pollo-frito.png'],
  ['/assets/bebidas.png', '/imagenes/categorias/bebidas.webp'],
  ['/assets/postres.png', '/imagenes/categorias/postres.webp'],
  ['/assets/productos/alitas_picantes.png', '/imagenes/productos/alitas-picantes.png'],
  ['/assets/productos/bucket_individual.png', '/imagenes/productos/bucket-individual.png'],
  ['/assets/productos/buger_vegetariana.png', '/imagenes/productos/hamburguesa-vegetariana.png'],
  ['/assets/productos/burger_bbq.png', '/imagenes/productos/hamburguesa-bbq.png'],
  ['/assets/productos/burger_clasica.png', '/imagenes/productos/hamburguesa-clasica.png'],
  ['/assets/productos/burger_doble.png', '/imagenes/productos/hamburguesa-doble.png'],
  ['/assets/productos/cocacola.png', '/imagenes/productos/coca-cola.png'],
  ['/assets/productos/hawaiana.png', '/imagenes/productos/pizza-hawaiana.png'],
  ['/assets/productos/limonada.png', '/imagenes/productos/limonada.png'],
  ['/assets/productos/mineral.png', '/imagenes/productos/agua-mineral.png'],
  ['/assets/productos/naranja.png', '/imagenes/productos/jugo-naranja.png'],
  ['/assets/productos/nuggets.png', '/imagenes/productos/nuggets.png'],
  ['/assets/productos/pizza_margarita.png', '/imagenes/productos/pizza-margarita.png'],
  ['/assets/productos/pizza_pepperoni.png', '/imagenes/productos/pizza-pepperoni.png'],
  ['/assets/productos/pizza_quesos.png', '/imagenes/productos/pizza-cuatro-quesos.png'],
  ['/assets/productos/pollo_combo_familiar.png', '/imagenes/productos/combo-familiar.png'],
  ['/assets/productos/vainilla.png', '/imagenes/productos/helado-vainilla.png'],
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
