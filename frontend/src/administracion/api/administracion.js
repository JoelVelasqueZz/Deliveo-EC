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
  }
};
