// Lo que cambia en un pedido se anota en order_events, en la misma transacción. PostgreSQL avisa y
// controladores/en-vivo.js lo reparte. Solo dice qué pedido cambió: los datos se piden con los permisos de siempre.

/** El restaurante no se entera de un pedido hasta que está pagado (o es en efectivo). */
const loVeElRestaurante = (o) => o.status !== 'pending' && (o.fulfillment === null || o.placed_at !== null || o.status === 'scheduled');

const anotarCambio = (client, order, { previo = order, paraRepartidores = false, tipo = order.status } = {}) => client.query(
  `INSERT INTO order_events (order_id, type, user_id, restaurant_id, courier_id, for_couriers) VALUES ($1, $2, $3, $4, $5, $6)`,
  [order.id, tipo, order.user_id, loVeElRestaurante(order) || loVeElRestaurante(previo) ? order.restaurant_id : null, order.delivery_person_id, paraRepartidores]
);

module.exports = { anotarCambio, loVeElRestaurante };
