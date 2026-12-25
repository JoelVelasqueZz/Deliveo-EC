// Todo lo que se le cuenta al cliente sobre su pedido sale de aquí: siempre una notificación en la app, y un correo
// solo al final, con el comprobante o con lo que pasa con su dinero (servicios/correos-pedido.js).
const pool = require('../configuracion/base-de-datos');
const { pedir } = require('./interno');
const { enviarComprobante, enviarCancelacion } = require('./correos-pedido');
const { numeroDe: numero, dolares } = require('./comprobante');
const { MINUTOS_PARA_ACEPTAR, diaYHora, hora } = require('./tiempos');

const CORREOS = { delivered: enviarComprobante, cancelled: enviarCancelacion };
const enElLocal = (o) => o.fulfillment === 'pickup';
const RESPUESTA = `tiene ${MINUTOS_PARA_ACEPTAR} minutos para aceptarlo`;
const MENSAJES = {
  created: ['order_created', '✅ Pedido creado', (o) => ({
    transfer: 'Recibimos tu pedido. Haz la transferencia y sube el comprobante para que confirmemos el pago',
    card: 'Recibimos tu pedido. Se enviará al restaurante cuando se apruebe el pago con tarjeta'
  }[o.payment_method] || (o.status === 'scheduled'
    ? `Tu pedido quedó programado para el ${diaYHora(o.scheduled_for)}` : `Tu pedido llegó a ${o.restaurant_name}, que ${RESPUESTA}`))],
  scheduled: ['status_changed', '🗓️ Pedido programado', (o) => `Pago aprobado. Tu pedido quedó programado para el ${diaYHora(o.scheduled_for)}`],
  placed: ['status_changed', '✅ Pedido enviado', (o, previo) => `${previo === 'pending' ? 'Pago aprobado. ' : ''}Tu pedido llegó a ${o.restaurant_name}, que ${RESPUESTA}`],
  confirmed: ['status_changed', '✅ Pedido confirmado', () => 'Tu pedido ha sido confirmado y pronto empezará a prepararse'],
  preparing: ['status_changed', '👨‍🍳 En preparación', (o) => (o.estimated_ready_at
    ? `${o.restaurant_name} aceptó tu pedido y lo está preparando. ${enElLocal(o) ? 'Estará listo' : 'Te llegará'} hacia las ${hora(enElLocal(o) ? o.estimated_ready_at : o.estimated_delivery)}`
    : 'Los chefs están preparando tu pedido')],
  ready: ['status_changed', '📦 Pedido listo', (o) => (enElLocal(o)
    ? `Tu pedido está listo. Recógelo en ${o.restaurant_name} y di tu PIN` : 'Tu pedido está listo, un repartidor lo recogerá pronto')],
  delivering: ['status_changed', '🚚 En camino', () => 'Tu pedido está en camino, llegará pronto'],
  delivered: ['status_changed', '🎉 Entregado', (o) => (enElLocal(o) ? 'Retiraste tu pedido. Esperamos que lo disfrutes' : '¡Tu pedido ha sido entregado! Esperamos que lo disfrutes')],
  cancelled: ['status_changed', '❌ Pedido cancelado', (o) => [
    'Tu pedido ha sido cancelado',
    o.cancelled_by !== 'customer' && o.cancel_reason && `Motivo: ${o.cancel_reason}`,
    { refunded: 'El pago fue reembolsado', refund_pending: 'Te devolveremos la transferencia', refund_review: 'Revisaremos tu comprobante y, si el dinero llegó, te lo devolveremos' }[o.payment_status]
  ].filter(Boolean).join('. ')]
};

// Lo que se le cuenta al restaurante, solo dentro de la app
const PARA_EL_RESTAURANTE = {
  placed: ['new_order', '🔔 Pedido nuevo', () => `tienes ${MINUTOS_PARA_ACEPTAR} minutos para aceptarlo`],
  cancelled: ['order_cancelled', '❌ Pedido cancelado', (o) => (o.cancelled_by === 'customer' ? 'lo canceló el cliente' : o.cancel_reason || 'lo canceló un administrador')]
};

/** La guarda y, en la misma operación, se lo dice a su conexión en vivo: cuando el aviso llega, ya se puede leer. */
const crearNotificacion = (userId, tipo, titulo, mensaje, orderId, url) => pool.query(
  `WITH nueva AS (INSERT INTO notifications (user_id, type, title, message, related_order_id, action_url)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING user_id, related_order_id)
   INSERT INTO order_events (order_id, type, user_id) SELECT related_order_id, 'notice', user_id FROM nueva`,
  [userId, tipo, titulo, mensaje, orderId, url]
);

/** El estado que ya conoce el restaurante no se le repite: "created" es un pedido nuevo que nació enviado. */
const avisarAlRestaurante = async (order, evento) => {
  const estado = evento === 'created' ? order.status : evento;
  if (order.fulfillment === null || !PARA_EL_RESTAURANTE[estado]) return;
  if (estado === 'cancelled' && (order.cancelled_by === 'restaurant' || !order.placed_at)) return;
  const [tipo, titulo, texto] = PARA_EL_RESTAURANTE[estado];
  const { id } = await pedir('auth', `/restaurantes/${order.restaurant_id}/cuenta`);
  if (id) await crearNotificacion(id, tipo, titulo, `Pedido #${numero(order.id)}: ${texto(order)}`, order.id, `/restaurant/orders?pedido=${order.id}`);
};

/**
 * Avisa al cliente. Nunca lanza errores: un correo que falla no puede estropear un pedido.
 * @param evento created o el estado al que pasó el pedido
 * @param previo el estado anterior
 */
const avisar = async (order, evento, previo) => {
  const aviso = MENSAJES[evento];
  if (!aviso) return;
  const [tipo, titulo, texto] = aviso;
  const mensaje = texto(order, previo);
  try {
    await crearNotificacion(order.user_id, tipo, titulo, `Pedido #${numero(order.id)}: ${mensaje}`, order.id, `/orders/${order.id}`);
  } catch (error) {
    console.error('Error al crear la notificación:', error.message);
  }
  await avisarAlRestaurante(order, evento).catch((error) => console.error('Error al avisar al restaurante:', error.message));
  // El correo sale por su cuenta: la respuesta no espera a Gmail
  CORREOS[evento]?.(order);
};

/** Un aviso en la app para cada administrador. Tampoco lanza errores. */
const avisarAdministradores = async (tipo, titulo, mensaje, order, url) => {
  try {
    const { ids } = await pedir('auth', '/administradores');
    await Promise.all(ids.map((id) => crearNotificacion(id, tipo, titulo, `Pedido #${numero(order.id)}: ${mensaje}`, order.id, url)));
  } catch (error) {
    console.error('Error al avisar a los administradores:', error.message);
  }
};
const avisarComprobante = (order) => avisarAdministradores('receipt_uploaded', '📎 Comprobante por revisar',
  `revisa el comprobante de ${dolares(order.total)} y confirma el pago`, order, `/orders/${order.id}`);
const avisarReclamo = (order) => avisarAdministradores('issue_opened', '📣 Reclamo por revisar', 'el cliente dice que algo faltó o vino mal', order, '/admin/issues');

/** Un aviso suelto en la app. Tampoco lanza errores. */
const notificar = async (userId, tipo, titulo, mensaje, order, url = `/orders/${order.id}`) => {
  await crearNotificacion(userId, tipo, titulo, `Pedido #${numero(order.id)}: ${mensaje}`, order.id, url)
    .catch((error) => console.error('Error al crear la notificación:', error.message));
};

module.exports = { avisar, avisarComprobante, avisarReclamo, notificar };
