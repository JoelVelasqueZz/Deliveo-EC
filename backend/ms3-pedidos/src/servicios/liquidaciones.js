// La liquidación semanal: lo que la plataforma debe a cada restaurante por lo entregado de lunes a domingo.
// Se cierra sola cuando termina la semana. Cerrada, sus importes no cambian y cada pedido queda unido a la suya.
const pool = require('../configuracion/base-de-datos');
const { SUMAS_RESTAURANTE } = require('./dinero');

const SIN_LIQUIDAR = "status = 'delivered' AND fulfillment IS NOT NULL AND settlement_id IS NULL";
const SEMANA = "DATE_TRUNC('week', delivered_at)::date";
// Unos minutos de margen, por si una entrega de última hora todavía se está guardando
const SEMANA_EN_CURSO = "DATE_TRUNC('week', LOCALTIMESTAMP - INTERVAL '5 minutes')::date";

const cerrarSemana = async (restaurantId, semana) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: pedidos } = await client.query(
      `SELECT id FROM orders WHERE ${SIN_LIQUIDAR} AND restaurant_id = $1 AND ${SEMANA} = $2::date ORDER BY id FOR UPDATE`, [restaurantId, semana]);
    if (pedidos.length > 0) {
      const ids = pedidos.map((p) => p.id);
      const { rows: [{ id }] } = await client.query(
        `INSERT INTO settlements (restaurant_id, week_start, orders_count, sales, discounts, tax, commission, courier_cost, payout, cash_collected, amount)
         SELECT $1, $2::date, ${SUMAS_RESTAURANTE} FROM orders WHERE id = ANY($3::uuid[]) RETURNING id`, [restaurantId, semana, ids]);
      await client.query('UPDATE orders SET settlement_id = $1 WHERE id = ANY($2::uuid[])', [id, ids]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/** Cierra las semanas que ya terminaron, también las que pasaron con los servicios apagados. */
const cerrarSemanas = async () => {
  const { rows } = await pool.query(
    `SELECT DISTINCT restaurant_id, ${SEMANA}::text AS semana FROM orders WHERE ${SIN_LIQUIDAR} AND ${SEMANA} < ${SEMANA_EN_CURSO}`);
  for (const { restaurant_id: id, semana } of rows) {
    // Si una falla, las demás se cierran igual y esa se reintenta en la siguiente vuelta
    try { await cerrarSemana(id, semana); } catch (error) { console.error(`Error al cerrar la semana ${semana} del restaurante ${id}:`, error.message); }
  }
};

const CAMPOS = `id, restaurant_id, week_start::text, (week_start + 6)::text AS week_end, orders_count, sales, discounts, tax, commission, courier_cost,
  payout, cash_collected, amount, status, paid_at, (SELECT o.restaurant_name FROM orders o WHERE o.settlement_id = settlements.id LIMIT 1) AS restaurant_name`;

/** @param alcance el restaurante, o null para todos */
const liquidaciones = async (alcance, { estado = null, pagina = 1, porPagina = 20 } = {}) => {
  const donde = 'WHERE ($1::uuid IS NULL OR restaurant_id = $1) AND ($2::varchar IS NULL OR status = $2)';
  const [{ rows }, { rows: [{ total }] }] = await Promise.all([
    pool.query(`SELECT ${CAMPOS} FROM settlements ${donde} ORDER BY week_start DESC, restaurant_name LIMIT $3 OFFSET $4`, [alcance, estado, porPagina, (pagina - 1) * porPagina]),
    pool.query(`SELECT COUNT(*)::int AS total FROM settlements ${donde}`, [alcance, estado])
  ]);
  return { settlements: rows, total, pages: Math.ceil(total / porPagina) };
};

/** Una liquidación con sus pedidos, o null si no existe o es de otro restaurante. */
const liquidacion = async (id, alcance) => {
  const { rows: [settlement] } = await pool.query(`SELECT ${CAMPOS} FROM settlements WHERE id = $1 AND ($2::uuid IS NULL OR restaurant_id = $2)`, [id, alcance]);
  if (!settlement) return null;
  const { rows: orders } = await pool.query(
    `SELECT id, delivered_at, fulfillment, payment_method, subtotal, tax, commission_rate, commission_amount, restaurant_payout
     FROM orders WHERE settlement_id = $1 ORDER BY delivered_at`, [id]);
  return { settlement, orders };
};

/** Lo que lleva acumulado un restaurante y todavía no se ha cerrado. */
const semanaAbierta = async (restaurantId) => {
  const { rows: [acumulado] } = await pool.query(
    `SELECT DATE_TRUNC('week', LOCALTIMESTAMP)::date::text AS week_start, (DATE_TRUNC('week', LOCALTIMESTAMP)::date + 6)::text AS week_end, ${SUMAS_RESTAURANTE}
     FROM orders WHERE ${SIN_LIQUIDAR} AND restaurant_id = $1`, [restaurantId]);
  return acumulado;
};

/** La marca como pagada. Devuelve false si ya lo estaba. */
const pagar = async (id, adminId) => (await pool.query(
  "UPDATE settlements SET status = 'paid', paid_at = NOW(), paid_by = $2 WHERE id = $1 AND status = 'pending'", [id, adminId])).rowCount > 0;

module.exports = { cerrarSemanas, liquidaciones, liquidacion, semanaAbierta, pagar };
