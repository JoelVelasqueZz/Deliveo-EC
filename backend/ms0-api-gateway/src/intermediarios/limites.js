// Límite de intentos por IP en las rutas que comprueban o envían claves.
const express = require('express');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const limite = (minutos, maximo, opciones = {}) => rateLimit({
  windowMs: minutos * 60 * 1000,
  limit: maximo,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' },
  ...opciones
});

router.use(['/api/auth/login', '/api/auth/2fa/verify', '/api/auth/totp/verify', '/api/auth/google/exchange', '/api/auth/password-reset/verify', '/api/auth/password-reset/reset'],
  limite(15, 50, { skipSuccessfulRequests: true }));
router.use(['/api/auth/register', '/api/auth/password-reset/request', '/api/auth/2fa/generate'], limite(15, 30));

module.exports = router;
