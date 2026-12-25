// "Faltó algo o vino mal": el cliente lo cuenta hasta 48 horas después y un administrador lo resuelve.
// Un pedido entregado no se reembolsa: se compensa con un cupón que solo sirve a esa persona y paga la plataforma.
const crypto = require('crypto');
const pool = require('../configuracion/base-de-datos');
const comprobantes = require('./comprobantes');
const { conPersonas } = require('./usuarios');
const { notificar, avisarReclamo } = require('./avisos');
const { textoDe } = require('./resenas');
const { rechazar, esUuid } = require('./interno');

const HORAS_PARA_RECLAMAR = 48;
const DIAS_DEL_CUPON = 60;
const TIPOS = ['missing', 'wrong', 'quality', 'other'];
const fotoDe = (orderId) => `reclamo-${orderId}`; // en la misma carpeta que los comprobantes, con otro nombre

const reclamar = async (orderId, userId, { type, description }) => {
  const { rows: [order] } = esUuid(orderId) ? await pool.query(
    `SELECT id, restaurant_id, status, (delivered_at > LOCALTIMESTAMP - INTERVAL '${HORAS_PARA_RECLAMAR} hours') AS a_tiempo FROM orders WHERE id = $1 AND user_id = $2`, [orderId, userId]) : { rows: [] };
  if (!order) throw rechazar(404, 'Pedido no encontrado');
  if (order.status !== 'delivered') throw rechazar(400, 'Podrás reportar un problema cuando te entreguen el pedido');
  if (!order.a_tiempo) throw rechazar(400, `Solo se puede reportar un problema hasta ${HORAS_PARA_RECLAMAR} horas después de la entrega`);
  if (!TIPOS.includes(type)) throw rechazar(400, 'Elige qué pasó');
  const texto = textoDe(description, 1000, 'La descripción admite hasta 1000 letras');
  if (!texto) throw rechazar(400, 'Cuéntanos qué pasó');
  const { rowCount } = await pool.query(
    'INSERT INTO order_issues (order_id, user_id, restaurant_id, type, description) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (order_id) DO NOTHING',
    [order.id, userId, order.restaurant_id, type, texto]);
  if (rowCount === 0) throw rechazar(409, 'Ya reportaste un problema con este pedido');
  await avisarReclamo(order);
};

/** La foto es opcional y se sube después del reclamo, mientras siga abierto. */
const ponerFoto = async (orderId, userId, contenido, declarado) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [reclamo] } = esUuid(orderId)
      ? await client.query('SELECT id, status, has_photo FROM order_issues WHERE order_id = $1 AND user_id = $2 FOR UPDATE', [orderId, userId]) : { rows: [] };
    if (!reclamo) throw rechazar(404, 'Reclamo no encontrado');
    if (reclamo.has_photo || reclamo.status !== 'open') throw rechazar(409, 'Este reclamo ya no admite otra foto');
    const { error, limpio } = comprobantes.revisar(contenido, declarado);
    if (error || declarado === 'application/pdf') throw rechazar(400, declarado === 'application/pdf' ? 'La foto debe ser JPG o PNG' : error);
    comprobantes.guardar(fotoDe(orderId.toLowerCase()), limpio);
    await client.query('UPDATE order_issues SET has_photo = true WHERE id = $1', [reclamo.id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/** El archivo, o null si no hay o esta persona no puede verlo. */
const leerFoto = async (orderId, { userId, role }) => {
  const { rowCount } = esUuid(orderId)
    ? await pool.query('SELECT 1 FROM order_issues WHERE order_id = $1 AND has_photo AND ($2 OR user_id = $3)', [orderId, role === 'admin', userId]) : { rowCount: 0 };
  return rowCount > 0 ? comprobantes.leer(fotoDe(orderId.toLowerCase())) : null;
};

/** El de un pedido, con su cupón si se aprobó. */
const reclamoDe = async (orderId) => (await pool.query(
  `SELECT i.id, i.type, i.description, i.has_photo, i.status, i.resolution, i.created_at, i.resolved_at,
          c.code AS coupon_code, c.value AS coupon_amount, c.valid_until AS coupon_valid_until
   FROM order_issues i LEFT JOIN coupons c ON c.id = i.coupon_id WHERE i.order_id = $1`, [orderId])).rows[0] ?? null;

const POR_PAGINA = 20;
const reclamos = async ({ estado, restaurante, pagina }) => {
  const donde = 'WHERE ($1::varchar IS NULL OR i.status = $1) AND ($2::uuid IS NULL OR i.restaurant_id = $2)';
  const [{ rows }, { rows: [{ total }] }] = await Promise.all([
    pool.query(
      `SELECT i.id, i.order_id, i.user_id, i.type, i.description, i.has_photo, i.status, i.resolution, i.created_at, i.resolved_at,
              o.restaurant_name, o.total AS order_total, o.delivered_at, c.code AS coupon_code, c.value AS coupon_amount,
              (SELECT string_agg(oi.quantity || ' x ' || oi.product_name, ', ' ORDER BY oi.product_name) FROM order_items oi WHERE oi.order_id = o.id) AS order_items
       FROM order_issues i JOIN orders o ON o.id = i.order_id LEFT JOIN coupons c ON c.id = i.coupon_id
       ${donde} ORDER BY (i.status = 'open') DESC, i.created_at DESC LIMIT ${POR_PAGINA} OFFSET $3`, [estado, restaurante, (pagina - 1) * POR_PAGINA]),
    pool.query(`SELECT COUNT(*)::int AS total FROM order_issues i ${donde}`, [estado, restaurante])
  ]);
  return { issues: await conPersonas(rows, { user_id: { customer_name: 'name', customer_email: 'email' } }), total, pages: Math.ceil(total / POR_PAGINA) };
};

/** Aprueba con un cupón por ese monto, o rechaza con una explicación. Solo una vez. */
const resolver = async (id, adminId, { approve, amount, resolution }) => {
  if (typeof approve !== 'boolean') throw rechazar(400, 'Indica si apruebas o rechazas el reclamo');
  const texto = textoDe(resolution, 500, 'La respuesta admite hasta 500 letras');
  if (!approve && !texto) throw rechazar(400, 'Explica por qué se rechaza: el cliente lo leerá');
  const client = await pool.connect();
  let reclamo;
  try {
    await client.query('BEGIN');
    ({ rows: [reclamo] } = esUuid(id) ? await client.query(
      'SELECT i.id, i.order_id, i.user_id, i.status, o.total FROM order_issues i JOIN orders o ON o.id = i.order_id WHERE i.id = $1 FOR UPDATE OF i', [id]) : { rows: [] });
    if (!reclamo) throw rechazar(404, 'Reclamo no encontrado');
    if (reclamo.status !== 'open') throw rechazar(409, 'Este reclamo ya está resuelto');
    let cupon = null;
    if (approve) {
      if (typeof amount !== 'number' || !(amount >= 0.01 && amount <= Number(reclamo.total)) || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
        throw rechazar(400, `El cupón va de $0.01 a $${reclamo.total}, lo que costó el pedido`);
      }
      // Sin dueño, el cupón serviría a cualquiera
      if (!reclamo.user_id) throw rechazar(409, 'La cuenta del cliente ya no existe: solo se puede rechazar');
      ({ rows: [cupon] } = await client.query(
        `INSERT INTO coupons (code, name, description, type, value, user_id, max_uses_per_user, max_uses_total, active, valid_until)
         VALUES ($1, $2, 'Por el problema que reportaste. Solo lo puedes usar tú, en un pedido.', 'fixed', $3, $4, 1, 1, true, LOCALTIMESTAMP + INTERVAL '${DIAS_DEL_CUPON} days') RETURNING id, code`,
        [`GRACIAS${crypto.randomBytes(4).toString('hex').toUpperCase()}`, `Compensación por tu pedido #${reclamo.order_id.slice(0, 8).toUpperCase()}`, amount, reclamo.user_id]));
    }
    await client.query('UPDATE order_issues SET status = $1, resolution = $2, coupon_id = $3, resolved_by = $4, resolved_at = NOW() WHERE id = $5',
      [approve ? 'approved' : 'rejected', texto, cupon?.id ?? null, adminId, reclamo.id]);
    await client.query('COMMIT');
    reclamo.cupon = cupon;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  if (reclamo.user_id) {
    await notificar(reclamo.user_id, 'issue_resolved', approve ? '🎁 Reclamo aprobado' : '📣 Reclamo revisado',
      approve ? `te dimos un cupón de $${amount.toFixed(2)}: ${reclamo.cupon.code}` : `revisamos tu reclamo. ${texto}`, { id: reclamo.order_id });
  }
};

module.exports = { reclamar, ponerFoto, leerFoto, reclamoDe, reclamos, resolver };
