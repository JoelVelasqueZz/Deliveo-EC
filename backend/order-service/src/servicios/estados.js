// Único lugar donde un pedido cambia de estado, con lo que eso implica para el pago y el cupón.
const pool = require('../config/database');
const { avisar } = require('./avisos');

class CambioInvalido extends Error {
  constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; }
}

const esEfectivo = (order) => !order.payment_method || order.payment_method === 'cash';

// Los pedidos con tarjeta de antes de esta versión tienen el pago solo en la tabla payments.
const SQL_TARJETA_PAGADA = `(payment_method = 'card' AND EXISTS (
  SELECT 1 FROM payments p WHERE p.order_id = orders.id AND p.status = 'completed'))`;

const alCancelar = async (client, order) => {
  // El cupón vuelve a estar disponible
  const usos = await client.query('DELETE FROM coupon_usage WHERE order_id = $1 RETURNING coupon_id', [order.id]);
  for (const { coupon_id } of usos.rows) {
    await client.query('UPDATE coupons SET current_uses = GREATEST(current_uses - 1, 0) WHERE id = $1', [coupon_id]);
  }
  // El reembolso de la tarjeta es simulado, como el cobro. La transferencia la tiene que devolver una persona.
  if (order.pagado) {
    const estado = order.payment_method === 'transfer' ? 'refund_pending' : 'refunded';
    await client.query('UPDATE orders SET payment_status = $1 WHERE id = $2', [estado, order.id]);
    await client.query("UPDATE payments SET status = $1 WHERE order_id = $2 AND status = 'completed'", [estado, order.id]);
  }
};

const alEntregar = async (client, order) => {
  if (!esEfectivo(order)) return;
  await client.query("UPDATE orders SET payment_status = 'completed', payment_confirmed_at = NOW() WHERE id = $1", [order.id]);
  await client.query("UPDATE payments SET status = 'completed' WHERE order_id = $1 AND status = 'pending'", [order.id]);
};

/**
 * Cambia el estado de un pedido y avisa al cliente.
 * @param revisar recibe el pedido (con .pagado) ya bloqueado y lanza CambioInvalido si no se puede
 * @param antes   opcional: algo más que guardar en la misma transacción
 */
const cambiarEstado = async (id, estado, { revisar, antes, por = null, notas = null }) => {
  const client = await pool.connect();
  let order;
  try {
    await client.query('BEGIN');
    const actual = await client.query(
      `SELECT *, (payment_status = 'completed' OR ${SQL_TARJETA_PAGADA}) AS pagado FROM orders WHERE id = $1 FOR UPDATE`, [id]
    );
    if (actual.rows.length === 0) throw new CambioInvalido(404, 'Pedido no encontrado');
    const previo = actual.rows[0];
    revisar(previo);
    if (antes) await antes(client, previo);

    await client.query(
      `UPDATE orders SET status = $1::varchar, updated_at = NOW(),
              picked_up_at = CASE WHEN $1::varchar = 'delivering' THEN NOW() ELSE picked_up_at END
       WHERE id = $2`,
      [estado, id]
    );
    if (estado === 'cancelled') await alCancelar(client, previo);
    if (estado === 'delivered') await alEntregar(client, previo);

    // El trigger de la base ya creó la fila del historial: aquí se completa con quién lo hizo
    await client.query(
      `UPDATE order_status_history SET change_type = $2, changed_by = $3, notes = COALESCE($4, notes)
       WHERE id = (SELECT id FROM order_status_history WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)`,
      [id, por ? 'manual' : 'automatic', por, notas]
    );
    order = (await client.query('SELECT * FROM orders WHERE id = $1', [id])).rows[0];
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  await avisar(order, estado);
  delete order.payment_token; // columna antigua, sin uso
  return order;
};

const responderError = (res, error, mensaje) => {
  if (error instanceof CambioInvalido) return res.status(error.codigo).json({ error: error.message });
  console.error(`${mensaje}:`, error.message);
  res.status(500).json({ error: mensaje });
};

/** Un pedido con tarjeta o transferencia no avanza hasta que esté pagado. */
const exigirPago = (order) => {
  if (order.status === 'pending' && !esEfectivo(order) && !order.pagado) {
    throw new CambioInvalido(400, order.payment_method === 'transfer'
      ? 'Primero revisa el comprobante y confirma el pago de la transferencia'
      : 'El cliente todavía no ha pagado este pedido');
  }
};

const TERMINADOS = { delivered: 'entregado', cancelled: 'cancelado' };
const revisarCambioDeAdmin = (estado) => (order) => {
  if (TERMINADOS[order.status]) throw new CambioInvalido(400, `Este pedido ya está ${TERMINADOS[order.status]} y no se puede cambiar`);
  if (order.status === estado) throw new CambioInvalido(400, 'El pedido ya está en ese estado');
  if (order.status === 'delivering' && estado !== 'cancelled') throw new CambioInvalido(400, 'El pedido ya está en camino: solo se puede cancelar');
  if (estado !== 'cancelled') exigirPago(order);
};

module.exports = { cambiarEstado, CambioInvalido, responderError, revisarCambioDeAdmin, SQL_TARJETA_PAGADA };
