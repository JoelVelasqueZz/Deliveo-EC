const pool = require('../configuracion/base-de-datos');
const { cambiarEstado, CambioInvalido, responderError } = require('../servicios/estados');
const { conPersonas } = require('../servicios/usuarios');
const { responderFallo } = require('../servicios/interno');

// Ver pedidos disponibles (estado "ready" sin asignar)
const getAvailableOrders = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        o.id,
        o.created_at,
        o.total,
        o.street,
        o.city,
        o.postal_code,
        o.reference,
        o.ready_at,
        o.payment_method,
        o.user_id,
        EXTRACT(EPOCH FROM (NOW() - COALESCE(o.ready_at, o.created_at))) / 60 AS minutes_waiting
      FROM orders o
      WHERE o.status = 'ready'
        AND o.user_id IS NOT NULL
        AND o.delivery_person_id IS NULL
      ORDER BY o.ready_at ASC NULLS LAST, o.created_at ASC
    `);

    const orders = await conPersonas(result.rows, { user_id: { customer_name: 'name', customer_phone: 'phone' } });
    res.json({ success: true, orders: orders.map(({ user_id, ...order }) => order) });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener pedidos disponibles');
  }
};

// Aceptar un pedido
const acceptOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const deliveryPersonId = req.user.userId;

    // Comprobar y asignar en una sola operación: si dos repartidores aceptan a la vez, gana uno
    const result = await pool.query(
      `UPDATE orders
       SET delivery_person_id = $1, accepted_at = NOW()
       WHERE id = $2 AND status = 'ready' AND delivery_person_id IS NULL
       RETURNING *`,
      [deliveryPersonId, orderId]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Pedido no disponible o ya fue asignado' });
    }

    console.log(`✅ Pedido ${orderId} asignado al repartidor ${deliveryPersonId}`);
    res.json({ success: true, order: result.rows[0] });
  } catch (error) {
    responderFallo(res, error, 'Error al aceptar pedido');
  }
};

// El repartidor recoge el pedido o lo entrega. Solo los suyos y en orden.
const avanzar = (estado, previo, mensaje) => async (req, res) => {
  const { userId } = req.user;
  try {
    const order = await cambiarEstado(req.params.orderId, estado, {
      revisar: (o) => {
        if (o.delivery_person_id !== userId || o.status !== previo) throw new CambioInvalido(404, mensaje);
      },
      por: userId
    });
    res.json({ success: true, order });
  } catch (error) {
    responderError(res, error, 'Error al actualizar estado');
  }
};
const markAsDelivering = avanzar('delivering', 'ready', 'Pedido no encontrado o no asignado a ti');
const confirmDelivery = avanzar('delivered', 'delivering', 'Pedido no encontrado o no está en camino');

// Ver entregas activas del repartidor
const getMyDeliveries = async (req, res) => {
  try {
    const deliveryPersonId = req.user.userId;

    const result = await pool.query(`
      SELECT o.*
      FROM orders o
      WHERE o.delivery_person_id = $1
        AND o.user_id IS NOT NULL
        AND o.status IN ('ready', 'delivering')
      ORDER BY
        CASE
          WHEN o.status = 'delivering' THEN 1
          WHEN o.status = 'ready' THEN 2
        END,
        o.accepted_at DESC
    `, [deliveryPersonId]);

    const deliveries = await conPersonas(result.rows, {
      user_id: { customer_name: 'name', customer_phone: 'phone', customer_email: 'email' }
    });
    res.json({ success: true, deliveries });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener entregas');
  }
};

// Historial de entregas del repartidor
const getDeliveryHistory = async (req, res) => {
  try {
    const deliveryPersonId = req.user.userId;
    const { startDate, endDate } = req.query;

    let query = `
      SELECT
        o.id,
        o.total,
        o.delivered_at,
        o.accepted_at,
        o.user_id,
        EXTRACT(EPOCH FROM (o.delivered_at - o.accepted_at)) / 60 AS delivery_time_minutes
      FROM orders o
      WHERE o.delivery_person_id = $1
        AND o.user_id IS NOT NULL
        AND o.status = 'delivered'
    `;

    const params = [deliveryPersonId];

    if (startDate && endDate) {
      query += ` AND o.delivered_at >= $2::date AND o.delivered_at < $3::date + 1`;
      params.push(startDate, endDate);
    }

    query += ` ORDER BY o.delivered_at DESC LIMIT 50`;

    const result = await pool.query(query, params);

    // Estadísticas del día
    const statsResult = await pool.query(`
      SELECT
        COUNT(*) as total_deliveries,
        COALESCE(SUM(total), 0) as total_earned,
        COALESCE(AVG(EXTRACT(EPOCH FROM (delivered_at - accepted_at)) / 60), 0) as avg_delivery_time
      FROM orders
      WHERE delivery_person_id = $1
        AND status = 'delivered'
        AND delivered_at >= CURRENT_DATE
    `, [deliveryPersonId]);

    const history = await conPersonas(result.rows, { user_id: { customer_name: 'name' } });
    res.json({
      success: true,
      history: history.map(({ user_id, ...entrega }) => entrega),
      stats: statsResult.rows[0]
    });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener historial');
  }
};

module.exports = {
  getAvailableOrders,
  acceptOrder,
  markAsDelivering,
  confirmDelivery,
  getMyDeliveries,
  getDeliveryHistory
};
