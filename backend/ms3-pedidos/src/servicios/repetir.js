// "Pedir de nuevo": lo mismo de un pedido anterior, con los precios de hoy y diciendo qué cambió.
const pool = require('../configuracion/base-de-datos');
const { pedir, rechazar, esUuid } = require('./interno');
const { centavos } = require('./precios');

const repetir = async (orderId, userId) => {
  const { rows: [order] } = esUuid(orderId) ? await pool.query('SELECT id, restaurant_id, restaurant_name FROM orders WHERE id = $1 AND user_id = $2', [orderId, userId]) : { rows: [] };
  if (!order) throw rechazar(404, 'Pedido no encontrado');
  const { rows: lineas } = await pool.query(
    `SELECT product_id, product_name, quantity, unit_price,
            (SELECT COALESCE(json_agg(json_build_object('id', x.extra_id, 'name', x.name, 'price', x.price)), '[]') FROM order_item_extras x WHERE x.order_item_id = oi.id) AS extras
     FROM order_items oi WHERE order_id = $1 ORDER BY product_name, id`, [order.id]);
  const { productos, extras, restaurantes } = await pedir('menu', '/productos/consulta', {
    metodo: 'POST', cuerpo: { productos: lineas.map((l) => l.product_id).filter(Boolean), extras: lineas.flatMap((l) => l.extras.map((x) => x.id)).filter(Boolean) }
  });
  const restaurante = restaurantes.find((r) => r.id === order.restaurant_id);
  if (restaurante?.status === 'suspended') return { restaurant: { id: restaurante.id, name: restaurante.name }, items: [], missing: [], changed: [], reason: `${restaurante.name} no está disponible por ahora` };

  const items = []; const missing = []; const changed = [];
  for (const linea of lineas) {
    const producto = productos.find((p) => p.id === linea.product_id);
    if (!producto?.disponible) { missing.push(linea.product_name); continue; }
    const quedan = linea.extras.filter((x) => extras.some((e) => e.id === x.id && e.product_id === producto.id && e.disponible));
    missing.push(...linea.extras.filter((x) => !quedan.includes(x)).map((x) => `${x.name} (extra de ${linea.product_name})`));
    const actuales = quedan.map(({ id }) => { const e = extras.find((x) => x.id === id); return { id, name: e.name, price: Number(e.price) }; });
    const suma = (precio, lista) => centavos(lista.reduce((n, x) => n + Number(x.price), Number(precio)));
    const [antes, ahora] = [suma(linea.unit_price, quedan), suma(producto.price, actuales)];
    if (antes !== ahora) changed.push({ name: producto.name, before: antes, now: ahora });
    items.push({ id: producto.id, name: producto.name, price: Number(producto.price), image_url: producto.image_url, quantity: linea.quantity, extras: actuales, restaurant_id: restaurante.id, restaurant_name: restaurante.name });
  }
  return { restaurant: restaurante ? { id: restaurante.id, name: restaurante.name } : null, items, missing, changed, reason: items.length === 0 ? 'Nada de este pedido está disponible ahora' : null };
};

module.exports = { repetir };
