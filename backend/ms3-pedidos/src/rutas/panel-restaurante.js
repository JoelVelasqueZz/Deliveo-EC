const express = require('express');
const router = express.Router();
const panel = require('../controladores/panel-restaurante');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { suRestaurante } = require('../intermediarios/alcance');

// Todo lo de aquí es del restaurante de la cuenta que entra
router.use(authMiddleware);
router.use(suRestaurante);

router.get('/orders', panel.getOrders);
router.get('/orders/:id', panel.getOrder);
router.post('/orders/:id/accept', panel.acceptOrder);
router.post('/orders/:id/reject', panel.rejectOrder);
router.post('/orders/:id/ready', panel.markReady);
router.post('/orders/:id/deliver', panel.deliverPickup);

module.exports = router;
