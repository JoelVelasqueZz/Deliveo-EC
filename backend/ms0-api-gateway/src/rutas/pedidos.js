const express = require('express');
const router = express.Router();
const { SERVICES } = require('../configuracion/direcciones');
const { reenviar } = require('../servicios/reenvio');
const { reenviarArchivo } = require('../controladores/comprobantes');
const { reenviarEnVivo } = require('../controladores/en-vivo');

router.route('/api/orders/:id/receipt')
  .put(express.raw({ type: () => true, limit: '5mb' }), reenviarArchivo)
  .get(reenviarArchivo);
router.get('/api/live', reenviarEnVivo);
['/api/admin', '/api/reports', '/api/delivery', '/api/notifications', '/api/addresses',
  '/api/coupons', '/api/orders', '/api/restaurant'
].forEach((prefijo) => reenviar(router, prefijo, SERVICES.orders));

module.exports = router;
