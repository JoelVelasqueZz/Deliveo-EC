const express = require('express');
const router = express.Router();
const twoFactorController = require('../controladores/dos-pasos');
const authMiddleware = require('../intermediarios/verificar-sesion');

// Rutas públicas (para login)
router.post('/generate', twoFactorController.createTwoFactorCode);
router.post('/verify', twoFactorController.verifyTwoFactorCode);

// Rutas protegidas (para configuración en perfil)
router.get('/status', authMiddleware, twoFactorController.getTwoFactorStatus);
router.post('/confirm/code', authMiddleware, twoFactorController.createConfirmationCode);
router.post('/confirm', authMiddleware, twoFactorController.confirmIdentity);
router.post('/toggle', authMiddleware, twoFactorController.toggleTwoFactor);

module.exports = router;
