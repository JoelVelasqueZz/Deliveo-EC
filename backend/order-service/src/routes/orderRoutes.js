const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const authMiddleware = require('../middlewares/authMiddleware');
const { isAdminOrDelivery } = require('../middlewares/roleMiddleware');

// Confirmar pago por QR (sin autenticación - solo necesita el token del pedido)
router.post('/confirm-payment', orderController.confirmPayment);

// ============================================
// Todas las rutas siguientes requieren autenticación
// ============================================
router.use(authMiddleware);

// Estadísticas de pedidos de un usuario (él mismo o un administrador)
router.get('/user/:userId/stats', orderController.getUserOrderStats);

// Crear orden
router.post('/', orderController.createOrder);

// Obtener órdenes del usuario
router.get('/', orderController.getUserOrders);

// Obtener orden específica
router.get('/:id', orderController.getOrderById);

// Actualizar estado de orden (el cliente tiene /cancel y /confirm-delivery)
router.patch('/:id/status', isAdminOrDelivery, orderController.updateOrderStatus);

// Cancelar orden
router.patch('/:id/cancel', orderController.cancelOrder);

// Confirmar entrega
router.patch('/:id/confirm-delivery', orderController.confirmDelivery);

module.exports = router;