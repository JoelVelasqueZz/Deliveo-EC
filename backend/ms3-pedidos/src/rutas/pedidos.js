const express = require('express');
const router = express.Router();
const orderController = require('../controladores/pedidos');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { isAdminOrDelivery, authorize } = require('../intermediarios/verificar-rol');
const { MAXIMO } = require('../servicios/comprobantes');
const despues = require('../controladores/despues-de-la-entrega');
const { exigirUuid } = require('../servicios/interno');

router.use(authMiddleware);
exigirUuid(router, 'id', 'userId');

// Estadísticas de pedidos de un usuario (él mismo o un administrador)
router.get('/user/:userId/stats', orderController.getUserOrderStats);

// Ver cuánto costaría y crear la orden. Los repartidores y restaurantes no piden con su cuenta de trabajo
const puedePedir = authorize('customer', 'admin');
router.post('/quote', puedePedir, orderController.quoteOrder);
router.post('/', puedePedir, orderController.createOrder);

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

// Generar otro PIN de entrega
router.post('/:id/pin', orderController.renewPin);

// Comprobante de transferencia: el cuerpo es el archivo tal cual
router.put('/:id/receipt', express.raw({ type: () => true, limit: MAXIMO }), orderController.uploadReceipt);
router.get('/:id/receipt', orderController.getReceipt);

// Comprobante del pedido ya entregado, en PDF
router.get('/:id/summary.pdf', orderController.getSummaryPdf);

// Después de la entrega
router.post('/:id/review', despues.createReview);
router.post('/:id/issue', despues.createIssue);
router.put('/:id/issue/photo', express.raw({ type: () => true, limit: MAXIMO }), despues.uploadIssuePhoto);
router.get('/:id/issue/photo', despues.getIssuePhoto);
router.get('/:id/repeat', despues.repeatOrder);

module.exports = router;