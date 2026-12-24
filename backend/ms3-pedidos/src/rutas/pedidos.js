const express = require('express');
const router = express.Router();
const orderController = require('../controladores/pedidos');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { isAdminOrDelivery } = require('../intermediarios/verificar-rol');
const { MAXIMO } = require('../servicios/comprobantes');

router.use(authMiddleware);

// Estadísticas de pedidos de un usuario (él mismo o un administrador)
router.get('/user/:userId/stats', orderController.getUserOrderStats);

// Crear orden
router.post('/', orderController.createOrder);

// Obtener órdenes del usuario
router.get('/', orderController.getUserOrders);

// IVA y costo de envío
router.get('/pricing', orderController.getPricing);

// Obtener orden específica
router.get('/:id', orderController.getOrderById);

// Actualizar estado de orden (el cliente tiene /cancel y /confirm-delivery)
router.patch('/:id/status', isAdminOrDelivery, orderController.updateOrderStatus);

// Cancelar orden
router.patch('/:id/cancel', orderController.cancelOrder);

// Confirmar entrega
router.patch('/:id/confirm-delivery', orderController.confirmDelivery);

// Comprobante de transferencia: el cuerpo es el archivo tal cual
router.put('/:id/receipt', express.raw({ type: () => true, limit: MAXIMO }), orderController.uploadReceipt);
router.get('/:id/receipt', orderController.getReceipt);

module.exports = router;