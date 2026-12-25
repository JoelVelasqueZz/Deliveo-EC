const express = require('express');
const router = express.Router();
const adminController = require('../controladores/administracion');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { isAdmin } = require('../intermediarios/verificar-rol');

// ============================================
// RUTAS DE ADMIN (Todas requieren autenticación y rol admin)
// ============================================

// Aplicar middlewares a todas las rutas
router.use(authMiddleware);
router.use(isAdmin);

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

module.exports = router;
