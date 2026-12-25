const express = require('express');
const router = express.Router();
const reportController = require('../controladores/reportes');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { isAdmin } = require('../intermediarios/verificar-rol');
const { elegido } = require('../intermediarios/alcance');

// ============================================
// TODAS LAS RUTAS REQUIEREN AUTENTICACIÓN Y ROL DE ADMIN
// ============================================
router.use(authMiddleware);
router.use(isAdmin);
router.use(elegido); // con ?restaurant_id, solo lo de ese restaurante

// Reporte de ventas
router.get('/sales', reportController.getSalesReport);

// Reporte de productos más vendidos
router.get('/top-products', reportController.getTopProductsReport);

// Cada restaurante, con su comisión y lo que recibe cada parte
router.get('/restaurants', reportController.getRestaurantsReport);

// Reporte de clientes
router.get('/customers', reportController.getCustomersReport);

// Reporte financiero
router.get('/financial', reportController.getFinancialReport);

// Reporte de pedidos por estado
router.get('/orders-by-status', reportController.getOrdersByStatusReport);

// Obtener categorías (para filtros)
router.get('/categories', reportController.getCategories);

module.exports = router;
