const express = require('express');
const router = express.Router();
const deliveryController = require('../controladores/entregas');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { isDelivery } = require('../intermediarios/verificar-rol');
const { exigirUuid } = require('../servicios/interno');

// Proteger todas las rutas - solo repartidores
router.use(authMiddleware);
router.use(isDelivery);
exigirUuid(router, 'orderId');

// Rutas
router.get('/available-orders', deliveryController.getAvailableOrders);
router.post('/accept-order/:orderId', deliveryController.acceptOrder);
router.patch('/mark-delivering/:orderId', deliveryController.markAsDelivering);
router.patch('/confirm-delivery/:orderId', deliveryController.confirmDelivery);
router.get('/my-deliveries', deliveryController.getMyDeliveries);
router.get('/history', deliveryController.getDeliveryHistory);

router.get('/earnings', deliveryController.getEarnings);
router.put('/location', deliveryController.updateLocation);

module.exports = router;
