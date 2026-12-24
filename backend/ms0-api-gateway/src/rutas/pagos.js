const express = require('express');
const router = express.Router();
const { SERVICES } = require('../configuracion/direcciones');
const { reenviar } = require('../servicios/reenvio');

reenviar(router, '/api/payments', SERVICES.payments);
reenviar(router, '/api/cards', SERVICES.payments);

module.exports = router;
