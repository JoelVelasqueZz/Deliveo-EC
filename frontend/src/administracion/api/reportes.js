import api from '../../compartido/api/api';

// Todos aceptan al final un restaurante; sin él, el reporte es de toda la plataforma

// ============================================
// REPORTE DE VENTAS
// ============================================
export const getSalesReport = async (startDate, endDate, groupBy = 'daily', restaurantId) => {
  try {
    const response = await api.get('/reports/sales', {
      params: { startDate, endDate, groupBy, restaurant_id: restaurantId || undefined }
    });
    return response.data;
  } catch (error) {
    console.error('Error al obtener reporte de ventas:', error);
    throw error.response?.data || error;
  }
};

// ============================================
// REPORTE DE PRODUCTOS MÁS VENDIDOS
// ============================================
export const getTopProductsReport = async (startDate, endDate, limit = 10, categoryId = null, restaurantId) => {
  try {
    const params = { startDate, endDate, limit, restaurant_id: restaurantId || undefined };
    if (categoryId) params.categoryId = categoryId;

    const response = await api.get('/reports/top-products', {
      params
    });
    return response.data;
  } catch (error) {
    console.error('Error al obtener reporte de productos:', error);
    throw error.response?.data || error;
  }
};

// ============================================
// REPORTE DE CLIENTES
// ============================================
export const getCustomersReport = async (startDate, endDate, type = 'all', restaurantId) => {
  try {
    const response = await api.get('/reports/customers', {
      params: { startDate, endDate, type, restaurant_id: restaurantId || undefined }
    });
    return response.data;
  } catch (error) {
    console.error('Error al obtener reporte de clientes:', error);
    throw error.response?.data || error;
  }
};

// ============================================
// REPORTE FINANCIERO
// ============================================
export const getFinancialReport = async (month, year, restaurantId) => {
  try {
    const response = await api.get('/reports/financial', {
      params: { month, year, restaurant_id: restaurantId || undefined }
    });
    return response.data;
  } catch (error) {
    console.error('Error al obtener reporte financiero:', error);
    throw error.response?.data || error;
  }
};

// ============================================
// REPORTE DE PEDIDOS POR ESTADO
// ============================================
export const getOrdersByStatusReport = async (startDate, endDate, restaurantId) => {
  try {
    const response = await api.get('/reports/orders-by-status', {
      params: { startDate, endDate, restaurant_id: restaurantId || undefined }
    });
    return response.data;
  } catch (error) {
    console.error('Error al obtener reporte de pedidos por estado:', error);
    throw error.response?.data || error;
  }
};

// ============================================
// REPORTE POR RESTAURANTE
// ============================================
export const getRestaurantsReport = async (startDate, endDate, restaurantId) => {
  try {
    const response = await api.get('/reports/restaurants', {
      params: { startDate, endDate, restaurant_id: restaurantId || undefined }
    });
    return response.data;
  } catch (error) {
    console.error('Error al obtener reporte por restaurante:', error);
    throw error.response?.data || error;
  }
};

// ============================================
// OBTENER CATEGORÍAS (para filtros)
// ============================================
export const getCategories = async (restaurantId) => {
  try {
    const response = await api.get('/reports/categories', { params: { restaurant_id: restaurantId || undefined } });
    return response.data;
  } catch (error) {
    console.error('Error al obtener categorías:', error);
    throw error.response?.data || error;
  }
};

export const reportService = {
  getSalesReport,
  getTopProductsReport,
  getCustomersReport,
  getFinancialReport,
  getOrdersByStatusReport,
  getRestaurantsReport,
  getCategories
};
