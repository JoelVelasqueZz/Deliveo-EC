// El efectivo que cobra un repartidor. Se queda con su envío y su propina; el resto es de la plataforma.
const pool = require('../configuracion/base-de-datos');
const { buscarUsuarios } = require('./usuarios');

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

/** Los repartidores que tienen efectivo por entregar, con sus pedidos. */
const deudas = async () => {
  const { rows } = await pool.query(`SELECT DISTINCT delivery_person_id AS id FROM orders WHERE delivery_person_id IS NOT NULL AND ${SIN_ENTREGAR}
    UNION SELECT courier_id FROM courier_cash_receipts`);
  const personas = await buscarUsuarios(rows.map((r) => r.id));
  const lista = await Promise.all(rows.map(async ({ id }) => ({
    id, name: personas.get(id)?.name ?? 'Cuenta eliminada', phone: personas.get(id)?.phone ?? null, ...await efectivoDe(id), receipts: await recibosDe(id)
  })));
  return lista.sort((a, b) => b.owed - a.owed);
};

/** Salda exactamente esos pedidos. Devuelve null, sin cambiar nada, si alguno ya no está por entregar o es de otro. */
const recibir = async (courierId, ids, adminId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, ${DEUDA} AS owed FROM orders WHERE id = ANY($1::uuid[]) AND delivery_person_id = $2 AND ${SIN_ENTREGAR} ORDER BY id FOR UPDATE`, [ids, courierId]);
    if (rows.length !== ids.length) {
      await client.query('ROLLBACK');
      return null;
    }
    const { rows: [recibo] } = await client.query(
      `INSERT INTO courier_cash_receipts (courier_id, amount, orders_count, received_by)
       SELECT $1, SUM(${DEUDA}), COUNT(*), $2 FROM orders WHERE id = ANY($3::uuid[]) RETURNING id, amount, orders_count, created_at`, [courierId, adminId, ids]);
    await client.query('UPDATE orders SET cash_receipt_id = $1 WHERE id = ANY($2::uuid[])', [recibo.id, ids]);
    await client.query('COMMIT');
    return recibo;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = { efectivoDe, recibosDe, deudas, recibir };
