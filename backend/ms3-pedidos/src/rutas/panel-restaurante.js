const express = require('express');
const router = express.Router();
const panel = require('../controladores/panel-restaurante');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { suRestaurante } = require('../intermediarios/alcance');
const cupones = require('../controladores/cupones-gestion');
const dinero = require('../controladores/liquidaciones');
const despues = require('../controladores/despues-de-la-entrega');
const { exigirUuid } = require('../servicios/interno');

// Todo lo de aquí es del restaurante de la cuenta que entra
router.use(authMiddleware);
router.use(suRestaurante);
exigirUuid(router, 'id');

router.get('/orders', panel.getOrders);
router.get('/orders/:id', panel.getOrder);
router.post('/orders/:id/accept', panel.acceptOrder);
router.post('/orders/:id/reject', panel.rejectOrder);
router.post('/orders/:id/ready', panel.markReady);
router.post('/orders/:id/deliver', panel.deliverPickup);

router.get('/coupons', cupones.getCoupons);
router.post('/coupons', cupones.createCoupon);
router.patch('/coupons/:id', cupones.updateCoupon);

router.get('/sales', dinero.getSales);
router.get('/settlements', dinero.getMySettlements);
router.get('/settlements/:id', dinero.getSettlement);

router.get('/reviews', despues.getMyReviews);
router.post('/reviews/:id/reply', despues.replyReview);

module.exports = router;
