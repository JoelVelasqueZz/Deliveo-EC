const express = require('express');
const router = express.Router();
const adminController = require('../controladores/administracion');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { isAdmin } = require('../intermediarios/verificar-rol');
const { elegido } = require('../intermediarios/alcance');
const cupones = require('../controladores/cupones-gestion');
const dinero = require('../controladores/liquidaciones');
const despues = require('../controladores/despues-de-la-entrega');
const { exigirUuid } = require('../servicios/interno');

// ============================================
// RUTAS DE ADMIN (Todas requieren autenticación y rol admin)
// ============================================

// Aplicar middlewares a todas las rutas
router.use(authMiddleware);
router.use(isAdmin);
router.use(elegido);
exigirUuid(router, 'id');

// Obtener estadísticas del dashboard
router.get('/stats', adminController.getDashboardStats);

// Obtener todos los pedidos (con filtros y paginación)
router.get('/orders', adminController.getAllOrders);

// Actualizar estado de pedido (admin)
router.patch('/orders/:id/status', adminController.updateOrderStatusAdmin);

// Confirmar el pago de una transferencia, después de ver el comprobante
router.post('/orders/:id/confirm-payment', adminController.confirmTransferPayment);

// Cerrar la devolución de una transferencia
router.post('/orders/:id/refund', adminController.resolveRefund);

// Cupones de la plataforma y de los restaurantes
router.get('/coupons', cupones.getCoupons);
router.post('/coupons', cupones.createCoupon);
router.patch('/coupons/:id', cupones.updateCoupon);

// Lo que se debe a cada restaurante por semana
router.get('/settlements', dinero.getSettlements);
router.get('/settlements/:id', dinero.getSettlement);
router.post('/settlements/:id/pay', dinero.paySettlement);

// Efectivo que los repartidores cobraron y deben entregar
router.get('/couriers/cash', dinero.getCourierCash);
router.post('/couriers/:id/cash', dinero.receiveCourierCash);

// Reclamos de los clientes
router.get('/issues', despues.getIssues);
router.post('/issues/:id/resolve', despues.resolveIssue);

module.exports = router;
