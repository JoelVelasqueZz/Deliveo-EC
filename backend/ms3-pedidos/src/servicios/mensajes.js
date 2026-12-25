// Los textos de las notificaciones de un pedido: [tipo, título, mensaje según el pedido]. No dependen de la base:
// también los usa base-de-datos/demo.js, para que la actividad de ejemplo diga lo mismo que la app.
const { MINUTOS_PARA_ACEPTAR, diaYHora, hora } = require('./tiempos');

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

/** [título, mensaje] */
const PARA_EL_ADMINISTRADOR = {
  comprobante: (o) => ['📎 Comprobante por revisar', `revisa el comprobante de $${Number(o.total).toFixed(2)} y confirma el pago`],
  reclamo: () => ['📣 Reclamo por revisar', 'el cliente dice que algo faltó o vino mal']
};

module.exports = { MENSAJES, PARA_EL_RESTAURANTE, PARA_EL_ADMINISTRADOR };
