const express = require('express');
const router = express.Router();
const { SERVICES } = require('../configuracion/direcciones');
const { reenviar } = require('../servicios/reenvio');
const { reenviarArchivo } = require('../controladores/comprobantes');

router.route('/api/orders/:id/receipt')
  .put(express.raw({ type: () => true, limit: '5mb' }), reenviarArchivo)
  .get(reenviarArchivo);
['/api/admin', '/api/reports', '/api/delivery', '/api/notifications', '/api/addresses',
  '/api/coupons', '/api/orders', '/api/restaurant'
].forEach((prefijo) => reenviar(router, prefijo, SERVICES.orders));

module.exports = router;
