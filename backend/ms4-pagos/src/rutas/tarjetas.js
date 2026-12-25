const express = require('express');
const router = express.Router();
const cardController = require('../controladores/tarjetas');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { exigirUuid } = require('../servicios/interno');

router.use(authMiddleware);
exigirUuid(router, 'id');

router.get('/', cardController.getUserCards);
router.post('/', cardController.saveCard);
router.patch('/:id/default', cardController.setDefaultCard);
router.delete('/:id', cardController.deleteCard);

module.exports = router;
