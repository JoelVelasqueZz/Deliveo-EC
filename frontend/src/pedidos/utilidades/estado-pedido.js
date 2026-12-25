// Cómo se muestra cada estado de un pedido, igual para los cuatro roles.
export const ESTADOS = {
  pending: { texto: 'Pendiente de pago', emoji: '⏳', clase: 'badge-pending' },
  scheduled: { texto: 'Programado', emoji: '🗓️', clase: 'badge-info' },
  placed: { texto: 'Esperando al restaurante', emoji: '🔔', clase: 'badge-pending' },
  confirmed: { texto: 'Confirmado', emoji: '✅', clase: 'badge-confirmed' }, // solo pedidos anteriores
  preparing: { texto: 'En preparación', emoji: '👨‍🍳', clase: 'badge-preparing' },
  ready: { texto: 'Listo', emoji: '📦', clase: 'badge-ready' },
  delivering: { texto: 'En camino', emoji: '🚚', clase: 'badge-delivering' },
  delivered: { texto: 'Entregado', emoji: '🎉', clase: 'badge-delivered' },
  cancelled: { texto: 'Cancelado', emoji: '❌', clase: 'badge-cancelled' }
};
export const estadoPedido = (status) => ESTADOS[status] || { texto: status, emoji: '', clase: 'badge-neutral' };

/** Hecho antes de que hubiera varios restaurantes. */
export const esAnterior = (order) => order.fulfillment === null;
export const esRetiro = (order) => order.fulfillment === 'pickup';
export const numeroDe = (order) => `#${order.id.slice(0, 8).toUpperCase()}`;

/** Mientras el restaurante no lo acepte, cancelar es gratis. */
export const sePuedeCancelar = (order) => ['pending', 'scheduled', 'placed'].includes(order.status) || (esAnterior(order) && order.status === 'confirmed');

export const ENTREGA = {
  hand: { emoji: '🤝', nombre: 'En mano', detalle: 'Le dictas un PIN al repartidor' },
  outside: { emoji: '🏠', nombre: 'Afuera', detalle: 'Sales a recibirlo, con PIN' },
  door: { emoji: '🚪', nombre: 'Dejar en la puerta', detalle: 'Sin PIN. Solo si pagas antes' }
};

export const QUIEN_CANCELO = { customer: 'el cliente', restaurant: 'el restaurante', admin: 'el administrador', system: 'el sistema' };
