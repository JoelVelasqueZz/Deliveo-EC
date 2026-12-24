const express = require('express');
const router = express.Router();
const { SERVICES } = require('../configuracion/direcciones');
const { reenviar } = require('../servicios/reenvio');

reenviar(router, '/api/menu', SERVICES.menu);
reenviar(router, '/api/favorites', SERVICES.menu);

module.exports = router;
