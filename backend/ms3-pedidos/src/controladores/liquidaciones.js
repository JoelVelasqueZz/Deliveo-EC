// Ventas y liquidaciones de cada restaurante, y el efectivo que entregan los repartidores.
const pool = require('../configuracion/base-de-datos');
const L = require('../servicios/liquidaciones');
const { SUMAS_RESTAURANTE } = require('../servicios/dinero');
const { deudas, recibir } = require('../servicios/efectivo');
const { revisarRango } = require('../servicios/fechas');
const { ruta, rechazar, esUuid } = require('../servicios/interno');

/** Lo vendido por el restaurante, según el día en que se entregó: así coincide con sus liquidaciones. */
const getSales = ruta(async (req) => {
  const { startDate, endDate } = revisarRango(req.query);
  const valores = [req.alcance, startDate, endDate];
  const cuando = 'COALESCE(delivered_at, created_at)'; // los más antiguos no guardaron la fecha de entrega
  const entregados = `restaurant_id = $1 AND status = 'delivered' AND ${cuando} >= $2::date AND ${cuando} < $3::date + 1`;
  const [{ rows: [totals] }, { rows: [{ cancelled }] }, { rows: days }, { rows: products }] = await Promise.all([
    pool.query(`SELECT ${SUMAS_RESTAURANTE} FROM orders WHERE ${entregados}`, valores),
    pool.query(`SELECT COUNT(*)::int AS cancelled FROM orders WHERE restaurant_id = $1 AND status = 'cancelled'
      AND (fulfillment IS NULL OR placed_at IS NOT NULL) AND created_at >= $2::date AND created_at < $3::date + 1`, valores),
    pool.query(`SELECT ${cuando}::date::text AS date, ${SUMAS_RESTAURANTE} FROM orders WHERE ${entregados} GROUP BY 1 ORDER BY 1 DESC`, valores),
    pool.query(`SELECT (ARRAY_AGG(oi.product_name ORDER BY o.created_at DESC))[1] AS name, SUM(oi.quantity)::int AS quantity, SUM(oi.subtotal) AS sales
      FROM order_items oi JOIN (SELECT id, created_at FROM orders WHERE ${entregados}) o ON o.id = oi.order_id
      GROUP BY COALESCE(oi.product_id::text, oi.product_name) ORDER BY quantity DESC, sales DESC LIMIT 10`, valores)
  ]);
  const { orders_count: orders, ...sumas } = totals;
  return { totals: { orders, cancelled, ...sumas }, days, products, filters: { startDate, endDate } };
});

const getMySettlements = ruta(async (req) => {
  const [cerradas, current] = await Promise.all([L.liquidaciones(req.alcance, { pagina: Math.max(1, parseInt(req.query.page) || 1) }), L.semanaAbierta(req.alcance)]);
  return { ...cerradas, current };
});

const getSettlements = ruta((req) => {
  const { status } = req.query;
  if (status && !['pending', 'paid'].includes(status)) throw rechazar(400, 'Estado inválido');
  return L.liquidaciones(req.alcance, { estado: status || null, pagina: Math.max(1, parseInt(req.query.page) || 1) });
});

const getSettlement = ruta(async (req) => {
  const encontrada = esUuid(req.params.id) ? await L.liquidacion(req.params.id, req.alcance) : null;
  if (!encontrada) throw rechazar(404, 'Liquidación no encontrada');
  return encontrada;
});

const paySettlement = ruta(async (req) => {
  if (!esUuid(req.params.id) || !(await L.liquidacion(req.params.id, null))) throw rechazar(404, 'Liquidación no encontrada');
  if (!(await L.pagar(req.params.id, req.user.userId))) throw rechazar(409, 'Esta liquidación ya estaba saldada');
  return { message: 'Liquidación marcada como saldada' };
});

const getCourierCash = ruta(async () => ({ couriers: await deudas() }));

/** El administrador manda la lista de pedidos que tenía a la vista: si mientras tanto cambió, no se marca nada. */
const receiveCourierCash = ruta(async (req) => {
  const { order_ids: ids } = req.body;
  if (!esUuid(req.params.id)) throw rechazar(404, 'Repartidor no encontrado');
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000 || !ids.every(esUuid) || new Set(ids).size !== ids.length) throw rechazar(400, 'Indica los pedidos que se saldan');
  const recibo = await recibir(req.params.id, ids, req.user.userId);
  if (!recibo) throw rechazar(409, 'La lista cambió: puede que ya se haya marcado. Actualiza y revisa de nuevo');
  return { message: `Recibidos $${recibo.amount}`, receipt: recibo };
});

module.exports = { getSales, getMySettlements, getSettlements, getSettlement, paySettlement, getCourierCash, receiveCourierCash };
