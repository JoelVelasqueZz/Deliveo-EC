// La propina que se deja después de la entrega. La cobra ms4-pagos, siempre con tarjeta.
const pool = require('../configuracion/base-de-datos');
const { anotarCambio } = require('./eventos-vivo');
const { notificar } = require('./avisos');
const { centavos } = require('./precios');

const DIAS = 7;

/** Por qué este pedido no admite una propina ahora, o null. */
const revisarPropina = (order) => {
  if (order.fulfillment !== 'delivery' || !order.delivery_person_id) return 'Este pedido no admite propina';
  if (order.status !== 'delivered') return 'Podrás dejar una propina cuando se entregue el pedido';
  if (Number(order.tip_amount) > 0 || Number(order.tip_after_amount) > 0) return 'Ya dejaste una propina en este pedido';
  if (Date.now() - new Date(order.delivered_at) > DIAS * 24 * 60 * 60 * 1000) return `La propina se puede dejar hasta ${DIAS} días después de la entrega`;
  return null;
};

/** Cobro de la propina aprobado. Recibirlo dos veces no la suma dos veces. */
const registrarPropina = async (id, { amount }) => {
  const client = await pool.connect();
  let order;
  try {
    await client.query('BEGIN');
    ({ rows: [order] } = await client.query(
      'UPDATE orders SET tip_after_amount = $2 WHERE id = $1 AND tip_after_amount = 0 RETURNING *', [id, centavos(Number(amount))]));
    if (order) await anotarCambio(client, order, { tipo: 'tip' });
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  if (order) await notificar(order.delivery_person_id, 'tip', '💛 Propina', `te dejaron $${Number(order.tip_after_amount).toFixed(2)}`, order, '/delivery/earnings');
  return 'aplicado';
};

module.exports = { revisarPropina, registrarPropina };
