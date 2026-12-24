const express = require('express');
const router = express.Router();
const { SERVICES } = require('../configuracion/direcciones');
const { proxyRequest, reenviar } = require('../servicios/reenvio');
const { redireccionGoogle } = require('../controladores/google');

router.get('/api/auth/google', redireccionGoogle);
router.get('/api/auth/google/callback', redireccionGoogle);

reenviar(router, '/api/auth/2fa', SERVICES.auth);
reenviar(router, '/api/auth/totp', SERVICES.auth);
reenviar(router, '/api/auth/password-reset', SERVICES.auth);
['/register', '/login', '/refresh-token', '/logout', '/logout-all', '/google/exchange'].forEach((ruta) => {
  router.post(`/api/auth${ruta}`, (req, res) => proxyRequest(req, res, SERVICES.auth));
});
router.get('/api/auth/profile', (req, res) => proxyRequest(req, res, SERVICES.auth));
router.patch('/api/auth/profile', (req, res) => proxyRequest(req, res, SERVICES.auth));
reenviar(router, '/api/users', SERVICES.auth);

module.exports = router;
