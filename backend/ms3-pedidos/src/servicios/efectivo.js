// El efectivo que cobra un repartidor. Se queda con su envío y su propina; el resto es de la plataforma.
const pool = require('../configuracion/base-de-datos');

// Puede ser negativo: si un cupón deja lo cobrado por debajo de su ganancia, la diferencia se le resta de lo que debe
const DEUDA = '(total - courier_fee - tip_amount)';
const SIN_ENTREGAR = `status = 'delivered' AND payment_method = 'cash' AND fulfillment = 'delivery' AND cash_receipt_id IS NULL`;

const efectivoDe = async (courierId) => {
  const { rows } = await pool.query(
    `SELECT id, restaurant_name, delivered_at, total AS collected, courier_fee + tip_amount AS kept, ${DEUDA} AS owed
     FROM orders WHERE delivery_person_id = $1 AND ${SIN_ENTREGAR} ORDER BY delivered_at`, [courierId]);
  return { owed: (Math.round(rows.reduce((suma, o) => suma + Number(o.owed) * 100, 0)) / 100).toFixed(2), orders: rows };
};

const recibosDe = async (courierId) => (await pool.query(
  'SELECT id, amount, orders_count, created_at FROM courier_cash_receipts WHERE courier_id = $1 ORDER BY created_at DESC LIMIT 20', [courierId])).rows;

module.exports = { DEUDA, SIN_ENTREGAR, efectivoDe, recibosDe };
