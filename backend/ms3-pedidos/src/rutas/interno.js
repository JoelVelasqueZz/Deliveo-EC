// Lo que otros servicios pueden pedir a pedidos. No se publica en el gateway.
const express = require('express');
const router = express.Router();
const pool = require('../configuracion/base-de-datos');
const { registrarPago, registrarReembolso } = require('../servicios/estados');
const { exigirClaveInterna, ruta, rechazar, esUuid } = require('../servicios/interno');

router.use(exigirClaveInterna);

const CAMPOS = 'id, user_id, restaurant_id, status, total, payment_method, payment_status';

router.get('/pedidos/:id', ruta(async (req) => {
  const { rows } = esUuid(req.params.id)
    ? await pool.query(`SELECT ${CAMPOS} FROM orders WHERE id = $1`, [req.params.id]) : { rows: [] };
  if (rows.length === 0) throw rechazar(404, 'Orden no encontrada');
  return { pedido: rows[0] };
}));

router.post('/pedidos/lote', ruta(async (req) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.every(esUuid)) throw rechazar(400, 'Identificadores inválidos');
  const { rows } = await pool.query(`SELECT ${CAMPOS} FROM orders WHERE id = ANY($1::uuid[])`, [ids]);
  return { pedidos: rows };
}));

// Lo que pasó con un cobro en ms4-pagos. Recibir dos veces lo mismo no tiene efecto.
const EVENTOS = { cobro_aprobado: registrarPago, pago_reembolsado: registrarReembolso };
router.post('/eventos', ruta(async (req) => {
  const { order_id: id, tipo, datos = {} } = req.body;
  if (!esUuid(id) || !Object.hasOwn(EVENTOS, tipo)) throw rechazar(400, 'Evento desconocido');
  return { resultado: await EVENTOS[tipo](id, datos) };
}));

// Se elimina la cuenta en ms1-autenticacion. O se borra todo lo suyo de esta base, o nada.
router.delete('/usuarios/:id', ruta(async (req) => {
  const { id } = req.params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [uso] } = await client.query(
      `SELECT EXISTS (SELECT 1 FROM orders WHERE (user_id = $1 OR delivery_person_id = $1) AND status NOT IN ('delivered', 'cancelled')) AS en_curso,
              EXISTS (SELECT 1 FROM orders WHERE delivery_person_id = $1)
                OR EXISTS (SELECT 1 FROM coupon_usage WHERE user_id = $1) AS con_historial`, [id]);
    if (uso.en_curso) throw rechazar(409, 'No se puede eliminar: tiene pedidos en curso. Puedes desactivar la cuenta');
    if (uso.con_historial) throw rechazar(409, 'No se puede eliminar: su historial de pedidos o entregas depende de esta cuenta. Puedes desactivarla');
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
}));

module.exports = router;
