import api from '../../compartido/api/api';

const couponService = {
  // ============================================
  // OBTENER TODOS LOS CUPONES ACTIVOS
  // ============================================
  getAllCoupons: async () => {
    const response = await api.get('/coupons');
    return response.data;
  },

  // ============================================
  // OBTENER CUPONES DISPONIBLES PARA EL USUARIO
  // ============================================
  getAvailableCoupons: async () => {
    const response = await api.get('/coupons/available');
    return response.data;
  },

  // ============================================
  // VALIDAR CUPÓN Y CALCULAR DESCUENTO
  // ============================================
  validateCoupon: async (code, { subtotal, restaurantId, fulfillment }) => {
    const response = await api.post('/coupons/validate', { code, subtotal, restaurant_id: restaurantId, fulfillment });
    return response.data;
  },

  // ============================================
  // OBTENER HISTORIAL DE CUPONES USADOS
  // ============================================
  getCouponHistory: async () => {
    const response = await api.get('/coupons/history');
    return response.data;
  }
};

export default couponService;
