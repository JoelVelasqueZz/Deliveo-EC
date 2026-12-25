// Cómo se muestra el pago de un pedido, igual para cliente y administrador

const METODOS = {
  cash: { icono: 'efectivo', text: 'Efectivo' },
  card: { icono: 'tarjeta', text: 'Tarjeta' },
  transfer: { icono: 'banco', text: 'Transferencia' }
};

export const paymentMethod = (order) => METODOS[order.payment_method] || { icono: 'tarjeta', text: 'Pago en línea' };

export const paymentStatusText = (order) => {
  if (order.payment_status === 'completed') return 'Pagado';
  if (order.payment_status === 'refunded') return 'Reembolsado';
  if (order.payment_status === 'refund_pending') return 'Devolución pendiente';
  if (order.payment_status === 'refund_review') return 'Devolución por revisar';
  if (order.payment_status === 'not_received') return 'El dinero no llegó';
  if (order.status === 'cancelled') return 'No se cobró';
  if (order.payment_method === 'cash') return order.status === 'delivered' ? 'Pagado' : 'Se paga al recibir';
  if (order.status === 'pending') return order.has_receipt ? 'Pago en revisión' : 'Pendiente de pago';
  return null; // pedidos antiguos: no consta
};

// Lo que el repartidor debe cobrar en la puerta
export const paymentToCollect = (order) => (order.payment_method === 'cash'
  ? `Cobrar $${parseFloat(order.total).toFixed(2)} en efectivo`
  : `Ya pagado (${paymentMethod(order).text.toLowerCase()})`);
