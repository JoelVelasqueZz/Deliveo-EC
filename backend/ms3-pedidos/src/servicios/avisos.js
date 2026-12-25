// Todo lo que se le cuenta al cliente sobre su pedido sale de aquí: notificación en la app y correo.
const pool = require('../configuracion/base-de-datos');
const { enviar, escapar } = require('./correo');
const { pedir } = require('./interno');
const { buscarUsuarios } = require('./usuarios');
const { MINUTOS_PARA_ACEPTAR, diaYHora, hora } = require('./tiempos');

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const METODOS = { cash: 'Efectivo contra entrega', card: 'Tarjeta', transfer: 'Transferencia bancaria' };
const enElLocal = (o) => o.fulfillment === 'pickup';
const RESPUESTA = `tiene ${MINUTOS_PARA_ACEPTAR} minutos para aceptarlo`;
const MENSAJES = {
  created: ['order_created', '✅ Pedido Creado', (o) => ({
    transfer: 'Recibimos tu pedido. Haz la transferencia y sube el comprobante para que confirmemos el pago',
    card: 'Recibimos tu pedido. Se enviará al restaurante cuando se apruebe el pago con tarjeta'
  }[o.payment_method] || (o.status === 'scheduled'
    ? `Tu pedido quedó programado para el ${diaYHora(o.scheduled_for)}` : `Tu pedido llegó a ${o.restaurant_name}, que ${RESPUESTA}`))],
  scheduled: ['status_changed', '🗓️ Pedido Programado', (o) => `Pago aprobado. Tu pedido quedó programado para el ${diaYHora(o.scheduled_for)}`],
  placed: ['status_changed', '✅ Pedido Enviado', (o, previo) => `${previo === 'pending' ? 'Pago aprobado. ' : ''}Tu pedido llegó a ${o.restaurant_name}, que ${RESPUESTA}`],
  confirmed: ['status_changed', '✅ Pedido Confirmado', () => 'Tu pedido ha sido confirmado y pronto empezará a prepararse'],
  preparing: ['status_changed', '👨‍🍳 En Preparación', (o) => (o.estimated_ready_at
    ? `${o.restaurant_name} aceptó tu pedido y lo está preparando. ${enElLocal(o) ? 'Estará listo' : 'Te llegará'} hacia las ${hora(enElLocal(o) ? o.estimated_ready_at : o.estimated_delivery)}`
    : 'Los chefs están preparando tu pedido')],
  ready: ['status_changed', '📦 Pedido Listo', (o) => (enElLocal(o)
    ? `Tu pedido está listo. Recógelo en ${o.restaurant_name} y di tu PIN` : 'Tu pedido está listo, un repartidor lo recogerá pronto')],
  delivering: ['status_changed', '🚚 En Camino', () => 'Tu pedido está en camino, llegará pronto'],
  delivered: ['status_changed', '🎉 Entregado', () => '¡Tu pedido ha sido entregado! Esperamos que lo disfrutes'],
  cancelled: ['status_changed', '❌ Pedido Cancelado', (o) => [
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

const numero = (id) => id.slice(0, 8).toUpperCase();
const dolares = (valor) => `$${parseFloat(valor).toFixed(2)}`;

const crearNotificacion = (userId, tipo, titulo, mensaje, orderId, url) => pool.query(
  `INSERT INTO notifications (user_id, type, title, message, related_order_id, action_url)
   VALUES ($1, $2, $3, $4, $5, $6)`,
  [userId, tipo, titulo, mensaje, orderId, url]
);

const detalle = async (order) => {
  const { rows } = await pool.query(
    'SELECT product_name, quantity, subtotal FROM order_items WHERE order_id = $1', [order.id]
  );
  return [
    ...rows.map((i) => `${i.quantity} x ${i.product_name}: ${dolares(i.subtotal)}`),
    ...(parseFloat(order.discount_amount) > 0 ? [`Descuento: -${dolares(order.discount_amount)}`] : []),
    ...(enElLocal(order) ? [] : [`Envío: ${dolares(order.delivery_fee)}`]),
    `IVA: ${dolares(order.tax)}`,
    ...(parseFloat(order.tip_amount) > 0 ? [`Propina: ${dolares(order.tip_amount)}`] : []),
    `Total: ${dolares(order.total)}`,
    `Pago: ${METODOS[order.payment_method] || order.payment_method}`,
    enElLocal(order) ? `Retiro en el local: ${order.restaurant_name}` : `Entrega: ${order.street}, ${order.city}`
  ];
};

const enviarCorreo = async (order, evento, titulo, mensaje) => {
  const usuarios = await buscarUsuarios([order.user_id, order.delivery_person_id]);
  const cliente = usuarios.get(order.user_id);
  if (!cliente) return;
  const lineas = evento === 'created' ? await detalle(order) : [];
  const r = evento === 'delivering' && usuarios.get(order.delivery_person_id);
  if (r) lineas.push(`Repartidor: ${r.name}${r.phone ? `, ${r.phone}` : ''}`);
  const enlace = `${FRONTEND_URL}/orders/${order.id}`;
  await enviar({
    para: cliente.email,
    asunto: `${titulo} #${numero(order.id)} - DELIVEO EC`,
    texto: [`Hola ${cliente.name}:`, `${mensaje}.`, lineas.join('\n'), `Ver el pedido: ${enlace}`].filter(Boolean).join('\n\n'),
    html: `<p>Hola ${escapar(cliente.name)}:</p><p>${escapar(mensaje)}.</p>`
      + (lineas.length ? `<p>${lineas.map(escapar).join('<br>')}</p>` : '')
      + `<p><a href="${escapar(enlace)}">Ver el pedido</a></p>`
  });
};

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
  enviarCorreo(order, evento, titulo, mensaje).catch((error) => console.error('Error al enviar el correo del pedido:', error.message));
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
