// Todo lo que se le cuenta al cliente sobre su pedido sale de aquí: siempre una notificación en la app, y un correo
// solo al final, con el comprobante o con lo que pasa con su dinero (servicios/correos-pedido.js).
const pool = require('../configuracion/base-de-datos');
const { pedir } = require('./interno');
const { enviarComprobante, enviarCancelacion } = require('./correos-pedido');
const { numeroDe: numero } = require('./comprobante');
const { MENSAJES, PARA_EL_RESTAURANTE, PARA_EL_ADMINISTRADOR } = require('./mensajes');

const CORREOS = { delivered: enviarComprobante, cancelled: enviarCancelacion };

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
const avisarComprobante = (order) => avisarAdministradores('receipt_uploaded',
  ...PARA_EL_ADMINISTRADOR.comprobante(order), order, `/orders/${order.id}`);
const avisarReclamo = (order) => avisarAdministradores('issue_opened', ...PARA_EL_ADMINISTRADOR.reclamo(), order, '/admin/issues');

/** Un aviso suelto en la app. Tampoco lanza errores. */
const notificar = async (userId, tipo, titulo, mensaje, order, url = `/orders/${order.id}`) => {
  await crearNotificacion(userId, tipo, titulo, `Pedido #${numero(order.id)}: ${mensaje}`, order.id, url)
    .catch((error) => console.error('Error al crear la notificación:', error.message));
};

module.exports = { avisar, avisarComprobante, avisarReclamo, notificar };
