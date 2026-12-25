import api from '../../compartido/api/api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

export const orderService = {
  // Cuánto costaría, con los precios y reglas de este momento
  getQuote: (pedido) => datos(api.post('/orders/quote', pedido)).then((r) => r.quote),
  createOrder: (pedido) => datos(api.post('/orders', pedido)),
  getUserOrders: (status) => datos(api.get('/orders', { params: status ? { status } : {} })),
  getOrderById: (id) => datos(api.get(`/orders/${id}`)),
  cancelOrder: (id) => datos(api.patch(`/orders/${id}/cancel`)),
  // Solo pedidos anteriores a los restaurantes: los nuevos los entrega el repartidor o el local
  confirmDelivery: (id) => datos(api.patch(`/orders/${id}/confirm-delivery`)),
  // Otro PIN de entrega, si el anterior se bloqueó o se compartió por error
  renewPin: (id) => datos(api.post(`/orders/${id}/pin`)),

  // Comprobante de una transferencia
  uploadReceipt: (id, file) => datos(api.put(`/orders/${id}/receipt`, file, { headers: { 'Content-Type': file.type } })),
  getReceipt: (id) => datos(api.get(`/orders/${id}/receipt`, { responseType: 'blob' }))
};
