const express = require('express');
const router = express.Router();
const paymentController = require('../controladores/pagos');
const authMiddleware = require('../intermediarios/verificar-sesion');
const adminMiddleware = require('../intermediarios/verificar-rol');
const { exigirUuid } = require('../servicios/interno');

// Webhook (sin sesión: pide PAYMENT_WEBHOOK_SECRET)
router.post('/webhook', paymentController.paymentWebhook);

// Rutas protegidas
router.use(authMiddleware);
exigirUuid(router, 'id', 'orderId');

// Procesar pago
router.post('/', paymentController.processPayment);

// Propina después de la entrega
router.post('/tip', paymentController.payTip);

// Obtener pago por order ID
router.get('/order/:orderId', paymentController.getPaymentByOrderId);

// Obtener historial de pagos del usuario
router.get('/user', paymentController.getUserPayments);

// Reembolsar pago (solo admin)
router.post('/:id/refund', adminMiddleware, paymentController.refundPayment);

module.exports = router;