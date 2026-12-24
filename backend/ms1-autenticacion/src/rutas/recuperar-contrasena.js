const express = require('express');
const router = express.Router();
const passwordResetController = require('../controladores/recuperar-contrasena');

// Rutas públicas (no requieren autenticación)
router.post('/request', passwordResetController.requestPasswordReset);
router.post('/verify', passwordResetController.verifyToken);
router.post('/reset', passwordResetController.resetPassword);

module.exports = router;
