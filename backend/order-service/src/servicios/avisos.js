// Todo lo que se le cuenta al cliente sobre su pedido sale de aquí: notificación en la app y correo.
const pool = require('../config/database');
const { enviar, escapar } = require('./correo');

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const METODOS = { cash: 'Efectivo contra entrega', card: 'Tarjeta', transfer: 'Transferencia bancaria' };
const MENSAJES = {
  created: ['order_created', '✅ Pedido Creado', (o) => ({
    transfer: 'Recibimos tu pedido. Haz la transferencia y sube el comprobante para que confirmemos el pago',
    card: 'Recibimos tu pedido. Se confirmará cuando se apruebe el pago con tarjeta'
  }[o.payment_method] || 'Tu pedido ha sido creado exitosamente')],
  confirmed: ['status_changed', '✅ Pedido Confirmado', () => 'Tu pedido ha sido confirmado y pronto empezará a prepararse'],
  preparing: ['status_changed', '👨‍🍳 En Preparación', () => 'Los chefs están preparando tu pedido'],
  ready: ['status_changed', '📦 Listo para Entrega', () => 'Tu pedido está listo, un repartidor lo recogerá pronto'],
  delivering: ['status_changed', '🚚 En Camino', () => 'Tu pedido está en camino, llegará pronto'],
  delivered: ['status_changed', '🎉 Entregado', () => '¡Tu pedido ha sido entregado! Esperamos que lo disfrutes'],
  cancelled: ['status_changed', '❌ Pedido Cancelado', (o) => ({
    refunded: 'Tu pedido ha sido cancelado y el pago fue reembolsado',
    refund_pending: 'Tu pedido ha sido cancelado. El restaurante te devolverá la transferencia'
  }[o.payment_status] || 'Tu pedido ha sido cancelado')]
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
    `Envío: ${dolares(order.delivery_fee)}`,
    `IVA: ${dolares(order.tax)}`,
    `Total: ${dolares(order.total)}`,
    `Pago: ${METODOS[order.payment_method] || order.payment_method}`,
    `Entrega: ${order.street}, ${order.city}`
  ];
};

const enviarCorreo = async (order, evento, titulo, mensaje) => {
  const { rows: [cliente] } = await pool.query('SELECT name, email FROM users WHERE id = $1', [order.user_id]);
  if (!cliente) return;
  const lineas = evento === 'created' ? await detalle(order) : [];
  if (evento === 'delivering' && order.delivery_person_id) {
    const { rows: [r] } = await pool.query('SELECT name, phone FROM users WHERE id = $1', [order.delivery_person_id]);
    if (r) lineas.push(`Repartidor: ${r.name}${r.phone ? `, ${r.phone}` : ''}`);
  }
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

/**
 * Avisa al cliente. Nunca lanza errores: un correo que falla no puede estropear un pedido.
 * @param evento created o el estado al que pasó el pedido
 */
const avisar = async (order, evento) => {
  const aviso = MENSAJES[evento];
  if (!aviso) return;
  const [tipo, titulo, texto] = aviso;
  const mensaje = texto(order);
  try {
    await crearNotificacion(order.user_id, tipo, titulo, `Pedido #${numero(order.id)}: ${mensaje}`, order.id, `/orders/${order.id}`);
  } catch (error) {
    console.error('Error al crear la notificación:', error.message);
  }
  // El correo sale por su cuenta: la respuesta no espera a Gmail
  enviarCorreo(order, evento, titulo, mensaje).catch((error) => console.error('Error al enviar el correo del pedido:', error.message));
};

const avisarComprobante = async (order) => {
  try {
    const { rows } = await pool.query("SELECT id FROM users WHERE role = 'admin' AND is_active = true");
    await Promise.all(rows.map((admin) => crearNotificacion(
      admin.id, 'receipt_uploaded', '📎 Comprobante por revisar',
      `Pedido #${numero(order.id)}: revisa el comprobante de ${dolares(order.total)} y confirma el pago`, order.id, `/orders/${order.id}`
    )));
  } catch (error) {
    console.error('Error al avisar del comprobante:', error.message);
  }
};

module.exports = { avisar, avisarComprobante };
