// Lo que otros servicios pueden pedir a pedidos. No se publica en el gateway.
const pool = require('../configuracion/base-de-datos');
const { registrarPago, registrarReembolso, destinoAlPagar, esAnterior } = require('../servicios/estados');
const { restauranteDe } = require('../servicios/restaurantes');
const { cancelarPorSuspension } = require('../servicios/tareas-pedidos');
const { revisarPropina, registrarPropina } = require('../servicios/propina');
const { rechazar, esUuid } = require('../servicios/interno');

const CAMPOS = 'id, user_id, restaurant_id, status, total, payment_method, payment_status';

const pedidoPorId = async (req) => {
  const { rows } = esUuid(req.params.id)
    ? await pool.query(`SELECT ${CAMPOS} FROM orders WHERE id = $1`, [req.params.id]) : { rows: [] };
  if (rows.length === 0) throw rechazar(404, 'Orden no encontrada');
  return { pedido: rows[0] };
};

const pedidosPorId = async (req) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.every(esUuid)) throw rechazar(400, 'Identificadores inválidos');
  const { rows } = await pool.query(`SELECT ${CAMPOS} FROM orders WHERE id = ANY($1::uuid[])`, [ids]);
  return { pedidos: rows };
};

// Antes de cobrar con tarjeta: si el restaurante ya no puede atender el pedido, no se cobra nada
const sePuedeCobrar = async (req) => {
  const { pedido } = await pedidoPorId(req);
  const { rows: [order] } = await pool.query('SELECT * FROM orders WHERE id = $1', [pedido.id]);
  const { estado, motivo } = order.status === 'pending' ? destinoAlPagar(order, esAnterior(order) ? null : await restauranteDe(order)) : {};
  return { pedido, motivo: estado === 'cancelled' ? motivo : null };
};

const sePuedeDarPropina = async (req) => {
  const { pedido } = await pedidoPorId(req);
  const { rows: [order] } = await pool.query('SELECT * FROM orders WHERE id = $1', [pedido.id]);
  return { pedido, motivo: revisarPropina(order) };
};

// Lo decide pedidos con el pedido bloqueado: si se está entregando a la vez, solo una de las dos cosas ocurre
const reembolsar = async (req) => {
  const { pedido } = await pedidoPorId(req);
  if (await registrarReembolso(pedido.id, { por: req.body.por }) === 'entregado') {
    throw rechazar(400, 'El pedido ya se entregó y su pago no se puede reembolsar');
  }
};

/** El menú avisa de que un restaurante fue suspendido. */
const restauranteSuspendido = async (req) => {
  if (!esUuid(req.params.id)) throw rechazar(400, 'Restaurante inválido');
  await cancelarPorSuspension(req.params.id);
};

/** Promedio y número de calificaciones de cada restaurante y producto. */
const calificaciones = async () => {
  const [restaurantes, productos] = await Promise.all([
    pool.query('SELECT restaurant_id AS id, ROUND(AVG(restaurant_rating), 1)::float AS promedio, COUNT(*)::int AS total FROM reviews GROUP BY 1'),
    pool.query('SELECT product_id AS id, ROUND(AVG(rating), 1)::float AS promedio, COUNT(*)::int AS total FROM review_products GROUP BY 1')
  ]);
  const porId = ({ rows }) => Object.fromEntries(rows.map(({ id, ...nota }) => [id, nota]));
  return { restaurantes: porId(restaurantes), productos: porId(productos) };
};

// Lo que pasó con un cobro en ms4-pagos. Recibir dos veces lo mismo no tiene efecto.
const EVENTOS = { cobro_aprobado: registrarPago, pago_reembolsado: registrarReembolso, propina_cobrada: registrarPropina };
const recibirEvento = async (req) => {
  const { order_id: id, tipo, datos = {} } = req.body;
  if (!esUuid(id) || !Object.hasOwn(EVENTOS, tipo)) throw rechazar(400, 'Evento desconocido');
  return { resultado: await EVENTOS[tipo](id, datos) };
};

const entregasEnCurso = async (req) => {
  if (!esUuid(req.params.id)) throw rechazar(400, 'Usuario inválido');
  const { rows: [{ total }] } = await pool.query(
    "SELECT COUNT(*)::int AS total FROM orders WHERE delivery_person_id = $1 AND status NOT IN ('delivered', 'cancelled')", [req.params.id]);
  return { total };
};

// Se elimina la cuenta en ms1-autenticacion. O se borra todo lo suyo de esta base, o nada.
const olvidarUsuario = async (req) => {
  const { id } = req.params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [uso] } = await client.query(
      `SELECT EXISTS (SELECT 1 FROM orders WHERE (user_id = $1 OR delivery_person_id = $1) AND status NOT IN ('delivered', 'cancelled')) AS en_curso,
              EXISTS (SELECT 1 FROM orders WHERE user_id = $1 AND payment_status IN ('refund_pending', 'refund_review')) AS por_devolver,
              EXISTS (SELECT 1 FROM orders WHERE delivery_person_id = $1)
                OR EXISTS (SELECT 1 FROM coupon_usage WHERE user_id = $1) AS con_historial`, [id]);
    if (uso.en_curso) throw rechazar(409, 'No se puede eliminar: tiene pedidos en curso. Puedes desactivar la cuenta');
    if (uso.por_devolver) throw rechazar(409, 'No se puede eliminar: hay dinero por devolver a esta persona');
    if (uso.con_historial) throw rechazar(409, 'No se puede eliminar: su historial de pedidos o entregas depende de esta cuenta. Puedes desactivarla');
    await client.query('DELETE FROM courier_locations WHERE courier_id = $1', [id]);
    await client.query('UPDATE reviews SET user_id = NULL WHERE user_id = $1', [id]);
    await client.query('UPDATE order_issues SET user_id = NULL WHERE user_id = $1', [id]);
    await client.query('DELETE FROM addresses WHERE user_id = $1', [id]);
    await client.query('DELETE FROM notifications WHERE user_id = $1', [id]);
    await client.query('UPDATE order_status_history SET changed_by = NULL WHERE changed_by = $1', [id]);
    await client.query('UPDATE orders SET user_id = NULL WHERE user_id = $1', [id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = { pedidoPorId, pedidosPorId, sePuedeCobrar, sePuedeDarPropina, reembolsar, restauranteSuspendido, calificaciones, recibirEvento, entregasEnCurso, olvidarUsuario };
