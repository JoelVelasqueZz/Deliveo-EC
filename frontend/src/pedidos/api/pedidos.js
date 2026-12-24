import api from '../../compartido/api/api';

export const orderService = {
  // Crear orden
  createOrder: async (orderData) => {
    const response = await api.post('/orders', orderData);
    return response.data;
  },

  // Obtener órdenes del usuario
  getUserOrders: async (status = null) => {
    const params = status ? { status } : {};
    const response = await api.get('/orders', { params });
    return response.data;
  },

  // Obtener orden por ID
  getOrderById: async (id) => {
    const response = await api.get(`/orders/${id}`);
    return response.data;
  },

  // Cancelar orden
  cancelOrder: async (id) => {
    const response = await api.patch(`/orders/${id}/cancel`);
    return response.data;
  },

  // Confirmar entrega (cliente)
  confirmDelivery: async (id) => {
    const response = await api.patch(`/orders/${id}/confirm-delivery`);
    return response.data;
  },

  // IVA y costo de envío
  getPricing: async () => {
    const response = await api.get('/orders/pricing');
    return response.data;
  },

  // Subir el comprobante de una transferencia
  uploadReceipt: async (id, file) => {
    const response = await api.put(`/orders/${id}/receipt`, file, { headers: { 'Content-Type': file.type } });
    return response.data;
  },

  // Descargar el comprobante (Blob)
  getReceipt: async (id) => {
    const response = await api.get(`/orders/${id}/receipt`, { responseType: 'blob' });
    return response.data;
  }
};