import api from '../../compartido/api/api';

export const adminService = {
  // Obtener estadísticas del dashboard
  getDashboardStats: async () => {
    const response = await api.get('/admin/stats');
    return response.data;
  },

  // Obtener todos los pedidos (con filtros)
  getAllOrders: async (filters = {}) => {
    const response = await api.get('/admin/orders', { params: filters });
    return response.data;
  },

  // Actualizar estado de un pedido (admin)
  updateOrderStatus: async (orderId, { status, notes, prep_minutes }) => {
    const response = await api.patch(`/admin/orders/${orderId}/status`, { status, notes, prep_minutes });
    return response.data;
  },

  // Confirmar el pago de una transferencia, después de ver el comprobante
  confirmTransferPayment: async (orderId) => {
    const response = await api.post(`/admin/orders/${orderId}/confirm-payment`);
    return response.data;
  },

  // Una transferencia por devolver: 'returned' (ya se devolvió) o 'not_received' (nunca llegó)
  refundOrder: async (orderId, result) => {
    const response = await api.post(`/admin/orders/${orderId}/refund`, { result });
    return response.data;
  },

  // Lo que se debe a cada restaurante por semana
  getSettlements: async (filtros) => (await api.get('/admin/settlements', { params: filtros })).data,
  getSettlement: async (id) => (await api.get(`/admin/settlements/${id}`)).data,
  paySettlement: async (id) => (await api.post(`/admin/settlements/${id}/pay`)).data,

  // Efectivo de los repartidores: se salda la lista exacta de pedidos que se ve en pantalla
  getCourierCash: async () => (await api.get('/admin/couriers/cash')).data,
  receiveCourierCash: async (courierId, orderIds) => (await api.post(`/admin/couriers/${courierId}/cash`, { order_ids: orderIds })).data,

  // Reclamos: se aprueban con un cupón o se rechazan con una explicación
  getIssues: async (filtros) => (await api.get('/admin/issues', { params: filtros })).data,
  resolveIssue: async (id, decision) => (await api.post(`/admin/issues/${id}/resolve`, decision)).data
};
