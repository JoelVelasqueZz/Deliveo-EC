// Lo que otros servicios pueden pedir a pagos. No se publica en el gateway.
const express = require('express');
const router = express.Router();
const interno = require('../controladores/interno');
const { exigirClaveInterna, ruta } = require('../servicios/interno');

router.use(exigirClaveInterna);

router.post('/eventos', ruta(interno.recibirEvento));
router.delete('/usuarios/:id', ruta(interno.olvidarUsuario));

module.exports = router;
