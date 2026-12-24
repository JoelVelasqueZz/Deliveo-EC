// Cómo se muestra el pago de un pedido, igual para cliente y administrador

const METODOS = {
  cash: { icon: '💵', text: 'Efectivo' },
  card: { icon: '💳', text: 'Tarjeta' },
  transfer: { icon: '🏦', text: 'Transferencia' }
};

export const paymentMethod = (order) => METODOS[order.payment_method] || { icon: '🌐', text: 'Pago Online' };

export const paymentStatusText = (order) => {
  if (order.payment_status === 'completed') return '✅ Pagado';
  if (order.payment_status === 'refunded') return '↩️ Reembolsado';
  if (order.payment_status === 'refund_pending') return '↩️ Devolución pendiente';
  if (order.status === 'cancelled') return 'No se cobró';
  if (order.payment_method === 'cash') return order.status === 'delivered' ? '✅ Pagado' : 'Se paga al recibir';
  if (order.status === 'pending') return '⏳ Pendiente de pago';
  return null; // pedidos antiguos: no consta
};
