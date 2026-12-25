// Cómo cambia un cobro cuando algo pasa en el pedido. Todo se puede recibir dos veces sin que cambie nada más.
const pool = require('../configuracion/base-de-datos');

const crear = (orderId, metodo, transaccion, { user_id, restaurant_id, total }, detalle = {}) => pool.query(
  `INSERT INTO payments (order_id, user_id, restaurant_id, amount, status, payment_method, transaction_id, payment_data)
   VALUES ($1, $2, $3, $4, 'completed', $5, $6, $7)
   ON CONFLICT DO NOTHING`,
  [orderId, user_id, restaurant_id, total, metodo, transaccion, JSON.stringify(detalle)]
);

const EVENTOS = {
  /** El pedido se canceló: 'refunded', o 'refund_pending' si el dinero lo tiene que devolver una persona. */
  reembolso: (orderId, { estado }) => pool.query(
    "UPDATE payments SET status = $1 WHERE order_id = $2 AND kind = 'order' AND status IN ('completed', 'refund_pending')",
    [estado === 'refund_pending' ? 'refund_pending' : 'refunded', orderId]
  ),
  /** Se entregó un pedido en efectivo. Si no se había registrado el pago al pedir, se crea ahora. */
  efectivo_cobrado: async (orderId, datos) => {
    const { rowCount } = await pool.query(
      `UPDATE payments SET status = 'completed'
       WHERE id = (SELECT id FROM payments WHERE order_id = $1 AND kind = 'order' AND status = 'pending' ORDER BY created_at DESC LIMIT 1)
         AND NOT EXISTS (SELECT 1 FROM payments WHERE order_id = $1 AND kind = 'order' AND status = 'completed')`, [orderId]
    );
    if (rowCount === 0) await crear(orderId, 'cash', `CASH-${orderId}`, datos);
  },
  /** Un administrador vio el comprobante. */
  transferencia_confirmada: (orderId, { confirmado_por, ...datos }) => crear(orderId, 'transfer', `TRANSFER-${orderId}`, datos, { confirmado_por })
};

/** Respuesta de pedidos a un cobro: si el pedido ya estaba cancelado, se devuelve el dinero (simulado). */
const alResponderPedidos = async (client, evento, { resultado }) => {
  if (evento.type === 'cobro_aprobado' && resultado === 'cancelado') {
    await client.query("UPDATE payments SET status = 'refunded' WHERE id = $1 AND status = 'completed'", [evento.payload.payment_id]);
  }
};

module.exports = { EVENTOS, alResponderPedidos };
