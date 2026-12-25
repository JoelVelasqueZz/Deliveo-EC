// Reseñas: una por pedido entregado. El restaurante ve su nota, los productos y el comentario;
// la del repartidor es solo para el repartidor.
const pool = require('../configuracion/base-de-datos');
const { nombreCorto } = require('./vistas');
const { conPersonas } = require('./usuarios');
const { notificar } = require('./avisos');
const { rechazar, esUuid } = require('./interno');

const esNota = (n) => Number.isInteger(n) && n >= 1 && n <= 5;
/** El texto sin espacios alrededor; null si no hay. Lanza un 400 si es demasiado largo o no es texto. */
const textoDe = (valor, maximo, mensaje) => {
  if (valor == null) return null;
  if (typeof valor !== 'string' || valor.trim().length > maximo) throw rechazar(400, mensaje);
  return valor.trim() || null;
};

const calificar = async (orderId, userId, datos) => {
  const { restaurant_rating: local, courier_rating: reparto = null, products = [] } = datos;
  const { rows: [order] } = esUuid(orderId)
    ? await pool.query('SELECT id, user_id, status, restaurant_id, delivery_person_id FROM orders WHERE id = $1 AND user_id = $2', [orderId, userId]) : { rows: [] };
  if (!order) throw rechazar(404, 'Pedido no encontrado');
  if (order.status !== 'delivered') throw rechazar(400, 'Podrás calificar el pedido cuando te lo entreguen');
  if (!esNota(local)) throw rechazar(400, 'Pon de 1 a 5 estrellas al restaurante');
  if (reparto !== null && !esNota(reparto)) throw rechazar(400, 'La calificación del repartidor va de 1 a 5 estrellas');
  if (reparto !== null && !order.delivery_person_id) throw rechazar(400, 'Este pedido no tuvo repartidor');
  const comentario = textoDe(datos.comment, 500, 'El comentario admite hasta 500 letras');

  const { rows: pedidos } = await pool.query('SELECT DISTINCT ON (product_id) product_id, product_name FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL', [orderId]);
  const nombres = new Map(pedidos.map((p) => [p.product_id, p.product_name]));
  if (!Array.isArray(products) || !products.every((p) => p && nombres.has(p.product_id) && esNota(p.rating)) || new Set(products.map((p) => p.product_id)).size !== products.length) {
    throw rechazar(400, 'Califica de 1 a 5 solo los productos de este pedido');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [resena] } = await client.query(
      `INSERT INTO reviews (order_id, user_id, restaurant_id, delivery_person_id, restaurant_rating, courier_rating, comment)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (order_id) DO NOTHING RETURNING id`,
      [order.id, userId, order.restaurant_id, order.delivery_person_id, local, reparto, comentario]);
    if (!resena) throw rechazar(409, 'Ya calificaste este pedido');
    for (const p of products) {
      await client.query('INSERT INTO review_products (review_id, product_id, product_name, rating) VALUES ($1, $2, $3, $4)', [resena.id, p.product_id, nombres.get(p.product_id), p.rating]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const PRODUCTOS = `(SELECT COALESCE(json_agg(json_build_object('product_id', x.product_id, 'name', x.product_name, 'rating', x.rating) ORDER BY x.product_name), '[]')
  FROM review_products x WHERE x.review_id = r.id) AS products`;

/** La de un pedido, como la escribió su cliente, o null. */
const resenaDe = async (orderId) => (await pool.query(
  `SELECT r.restaurant_rating, r.courier_rating, r.comment, r.reply, r.replied_at, r.created_at, ${PRODUCTOS} FROM reviews r WHERE r.order_id = $1`, [orderId])).rows[0] ?? null;

const POR_PAGINA = 10;
/** Las de un restaurante, con el nombre corto de quien escribe y nada más de esa persona ni de su pedido. */
const resenasDe = async (restaurantId, pagina = 1) => {
  const [{ rows }, { rows: [resumen] }] = await Promise.all([
    pool.query(
      `SELECT r.id, r.user_id, r.restaurant_rating, r.comment, r.reply, r.replied_at, r.created_at, ${PRODUCTOS}
       FROM reviews r WHERE r.restaurant_id = $1 ORDER BY r.created_at DESC LIMIT ${POR_PAGINA} OFFSET $2`, [restaurantId, (pagina - 1) * POR_PAGINA]),
    pool.query(`SELECT COUNT(*)::int AS total, COALESCE(ROUND(AVG(restaurant_rating), 1), 0)::float AS average,
        COUNT(*) FILTER (WHERE reply IS NULL)::int AS unanswered FROM reviews WHERE restaurant_id = $1`, [restaurantId])
  ]);
  const conNombre = await conPersonas(rows, { user_id: { cliente: 'name' } });
  return {
    reviews: conNombre.map(({ user_id: _, cliente, ...resena }) => ({ ...resena, customer_name: nombreCorto(cliente) })),
    summary: resumen, pages: Math.ceil(resumen.total / POR_PAGINA)
  };
};

/** Responder otra vez corrige la respuesta anterior. */
const responder = async (id, restaurantId, reply) => {
  const texto = textoDe(reply, 500, 'La respuesta admite hasta 500 letras');
  if (!texto) throw rechazar(400, 'Escribe la respuesta');
  const { rows: [resena] } = esUuid(id) ? await pool.query(
    `UPDATE reviews r SET reply = $1, replied_at = NOW() FROM (SELECT id, reply FROM reviews WHERE id = $2 AND restaurant_id = $3 FOR UPDATE) antes
     WHERE r.id = antes.id RETURNING r.order_id, r.user_id, antes.reply AS anterior`, [texto, id, restaurantId]) : { rows: [] };
  if (!resena) throw rechazar(404, 'Reseña no encontrada');
  if (resena.user_id && !resena.anterior) await notificar(resena.user_id, 'review_reply', '💬 Respondieron tu reseña', 'el restaurante respondió tu reseña', { id: resena.order_id });
};

/** Lo que sus clientes le ponen a un repartidor. */
const notaDeRepartidor = async (courierId) => (await pool.query(
  'SELECT COUNT(courier_rating)::int AS total, COALESCE(ROUND(AVG(courier_rating), 1), 0)::float AS average FROM reviews WHERE delivery_person_id = $1', [courierId])).rows[0];

module.exports = { calificar, resenaDe, resenasDe, responder, notaDeRepartidor, textoDe };
