const pool = require('../configuracion/base-de-datos');
const { CambioInvalido, responderError } = require('../servicios/estados');
const { avanzarReparto } = require('../servicios/reparto');
const { comoEstan } = require('../servicios/restaurantes');
const { anotarCambio } = require('../servicios/eventos-vivo');
const { paraRepartidor } = require('../servicios/vistas');
const { conPersonas } = require('../servicios/usuarios');
const { efectivoDe, recibosDe } = require('../servicios/efectivo');
const { notaDeRepartidor } = require('../servicios/resenas');
const { responderFallo, esUuid } = require('../servicios/interno');

/** Dónde recoger cada pedido. Si el menú no responde, la lista sale igual, sin la dirección del local. */
const conLocal = async (orders) => {
  const locales = await comoEstan(orders.map((o) => o.restaurant_id)).catch(() => new Map());
  return orders.map((o) => {
    const r = locales.get(o.restaurant_id);
    return { ...o, restaurant_name: o.restaurant_name ?? r?.name ?? null, restaurant_address: r ? [r.address, r.city].filter(Boolean).join(', ') : null };
  });
};

// Un retiro no se reparte, y nadie se lleva su propio pedido
const DISPONIBLE = `status = 'ready' AND delivery_person_id IS NULL AND user_id IS NOT NULL AND fulfillment IS DISTINCT FROM 'pickup'`;

// Ver pedidos disponibles. Del cliente, solo a dónde va: el nombre y el teléfono, al aceptarlo.
const getAvailableOrders = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT *, EXTRACT(EPOCH FROM (NOW() - COALESCE(ready_at, created_at))) / 60 AS minutes_waiting
       FROM orders WHERE ${DISPONIBLE} AND user_id <> $1
       ORDER BY ready_at ASC NULLS LAST, created_at ASC`, [req.user.userId]);
    res.json({ success: true, orders: await conLocal(rows.map((o) => ({ ...paraRepartidor(o), minutes_waiting: o.minutes_waiting }))) });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener pedidos disponibles');
  }
};

// Aceptar un pedido
const acceptOrder = async (req, res) => {
  const { orderId } = req.params;
  const { userId } = req.user;
  const client = await pool.connect();
  try {
    if (!esUuid(orderId)) throw new CambioInvalido(404, 'Pedido no encontrado');
    await client.query('BEGIN');
    // Comprobar y asignar en una sola operación: si dos repartidores aceptan a la vez, gana uno
    const { rows: [order] } = await client.query(
      `UPDATE orders SET delivery_person_id = $1, accepted_at = NOW()
       WHERE id = $2 AND ${DISPONIBLE} AND user_id <> $1
       RETURNING *`, [userId, orderId]);
    if (!order) throw new CambioInvalido(400, 'Pedido no disponible o ya fue asignado');
    await anotarCambio(client, order, { tipo: 'assigned', paraRepartidores: true });
    await client.query('COMMIT');
    res.json({ success: true, order: paraRepartidor(order) });
  } catch (error) {
    await client.query('ROLLBACK');
    responderError(res, error, 'Error al aceptar pedido');
  } finally {
    client.release();
  }
};

const avanzar = (estado) => async (req, res) => {
  try {
    res.json({ success: true, order: await avanzarReparto(req.params.orderId, estado, { courierId: req.user.userId, pin: req.body.pin }) });
  } catch (error) {
    responderError(res, error, 'Error al actualizar estado');
  }
};
const markAsDelivering = avanzar('delivering');
const confirmDelivery = avanzar('delivered');

// Ver entregas activas del repartidor
const getMyDeliveries = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM orders
       WHERE delivery_person_id = $1 AND user_id IS NOT NULL AND status IN ('ready', 'delivering')
       ORDER BY (status = 'delivering') DESC, accepted_at DESC`, [req.user.userId]);
    const deliveries = await conPersonas(rows, { user_id: { customer_name: 'name', customer_phone: 'phone' } });
    res.json({
      success: true,
      deliveries: await conLocal(deliveries.map((o) => ({ ...paraRepartidor(o), customer_name: o.customer_name, customer_phone: o.customer_phone })))
    });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener entregas');
  }
};

// Lo que gana por un pedido. Los anteriores a la sesión 5 no guardaron cuánto era para él.
const GANADO = 'COALESCE(courier_fee + tip_amount + tip_after_amount, 0)';

// Historial de entregas del repartidor
const getDeliveryHistory = async (req, res) => {
  try {
    const { userId } = req.user;
    const { startDate, endDate } = req.query;
    const conFechas = Boolean(startDate && endDate);
    const [{ rows }, { rows: [stats] }] = await Promise.all([
      pool.query(
        `SELECT *, EXTRACT(EPOCH FROM (delivered_at - accepted_at)) / 60 AS delivery_time_minutes FROM orders
         WHERE delivery_person_id = $1 AND user_id IS NOT NULL AND status = 'delivered'
         ${conFechas ? 'AND delivered_at >= $2::date AND delivered_at < $3::date + 1' : ''}
         ORDER BY delivered_at DESC LIMIT 50`, conFechas ? [userId, startDate, endDate] : [userId]),
      pool.query(
        `SELECT COUNT(*) AS total_deliveries, COALESCE(SUM(${GANADO}), 0) AS total_earned,
                COALESCE(AVG(EXTRACT(EPOCH FROM (delivered_at - accepted_at)) / 60), 0) AS avg_delivery_time
         FROM orders WHERE delivery_person_id = $1 AND status = 'delivered' AND delivered_at >= CURRENT_DATE`, [userId])
    ]);
    const history = await conPersonas(rows, { user_id: { customer_name: 'name' } });
    res.json({
      success: true,
      history: history.map((o) => ({ ...paraRepartidor(o), customer_name: o.customer_name, delivery_time_minutes: o.delivery_time_minutes })),
      stats
    });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener historial');
  }
};

// Ganancias (envío y propinas) y el efectivo que cobró y debe entregar a la plataforma
const getEarnings = async (req, res) => {
  try {
    const { userId } = req.user;
    const [{ rows: [ganancias] }, { rows: dias }, efectivo, recibos, rating] = await Promise.all([
      pool.query(
        `SELECT COALESCE(SUM(${GANADO}) FILTER (WHERE delivered_at >= CURRENT_DATE), 0) AS today,
                COALESCE(SUM(${GANADO}) FILTER (WHERE delivered_at >= date_trunc('week', CURRENT_DATE)), 0) AS week,
                COALESCE(SUM(${GANADO}), 0) AS total,
                COALESCE(SUM(courier_fee), 0) AS fees, COALESCE(SUM(tip_amount + tip_after_amount), 0) AS tips,
                COUNT(*)::int AS deliveries
         FROM orders WHERE delivery_person_id = $1 AND status = 'delivered' AND fulfillment IS NOT NULL`, [userId]),
      pool.query(
        `SELECT TO_CHAR(delivered_at, 'YYYY-MM-DD') AS date, COUNT(*)::int AS deliveries, SUM(courier_fee) AS fees, SUM(tip_amount + tip_after_amount) AS tips
         FROM orders WHERE delivery_person_id = $1 AND status = 'delivered' AND fulfillment IS NOT NULL
         GROUP BY 1 ORDER BY 1 DESC LIMIT 14`, [userId]),
      efectivoDe(userId),
      recibosDe(userId),
      notaDeRepartidor(userId)
    ]);
    res.json({ success: true, earnings: ganancias, days: dias, cash: efectivo, receipts: recibos, rating });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener tus ganancias');
  }
};

// Última posición conocida. Solo se guarda: el mapa llegará con las apps.
const updateLocation = async (req, res) => {
  const { latitude, longitude, accuracy_meters: precision = null } = req.body;
  const entre = (n, minimo, maximo) => typeof n === 'number' && n >= minimo && n <= maximo;
  if (!entre(latitude, -90, 90) || !entre(longitude, -180, 180) || (precision !== null && !entre(precision, 0, 1e6))) {
    return res.status(400).json({ error: 'La ubicación no es válida' });
  }
  try {
    await pool.query(
      `INSERT INTO courier_locations (courier_id, latitude, longitude, accuracy_meters) VALUES ($1, $2, $3, $4)
       ON CONFLICT (courier_id) DO UPDATE SET latitude = $2, longitude = $3, accuracy_meters = $4, updated_at = NOW()`,
      [req.user.userId, latitude, longitude, precision]);
    res.json({ success: true });
  } catch (error) {
    responderFallo(res, error, 'Error al guardar la ubicación');
  }
};

module.exports = {
  getAvailableOrders, acceptOrder, markAsDelivering, confirmDelivery, getMyDeliveries, getDeliveryHistory, getEarnings, updateLocation
};
