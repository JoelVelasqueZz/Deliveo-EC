const express = require('express');
const router = express.Router();
const authController = require('../controladores/autenticacion');
const authMiddleware = require('../intermediarios/verificar-sesion');
const passport = require('../configuracion/passport');
const { isAdmin } = require('../intermediarios/verificar-rol');
const googleController = require('../controladores/google');
const { exigirUuid } = require('../servicios/interno');
const { leerApp, vueltaConError } = require('../servicios/apps');

exigirUuid(router, 'userId');
// ============================================
// RUTAS PÚBLICAS (sin autenticación)
// ============================================

// Registro de usuario
router.post('/register', authController.register);

// Login de usuario
router.post('/login', authController.login);

// Refresh token - Renovar access token
router.post('/refresh-token', authController.refreshAccessToken);

// Logout - Revocar un refresh token específico
router.post('/logout', authController.logout);

// ============================================
// RUTAS PROTEGIDAS (requieren autenticación)
// ============================================

// Obtener perfil del usuario autenticado
router.get('/profile', authMiddleware, authController.getProfile);

// Actualizar perfil del usuario autenticado
router.patch('/profile', authMiddleware, authController.updateProfile);

// Logout All - Revocar todos los refresh tokens del usuario
router.post('/logout-all', authMiddleware, authController.logoutAll);

// ============================================
// RUTAS PARA OTROS MICROSERVICIOS (reenvían el token del usuario)
// ============================================

// Verificar si un usuario existe (usado por otros microservicios)
router.get('/users/:userId', authMiddleware, authController.verifyUser);

// ============================================
// RUTAS DE ADMIN
// ============================================

// Obtener todos los usuarios (para admin)
router.get('/admin/users', authMiddleware, isAdmin, authController.getAllUsers);

// Obtener conteo de usuarios (para admin)
router.get('/admin/users-count', authMiddleware, isAdmin, authController.getUsersCount);

// Quién empezó: la web, o una app del celular que manda su nombre y su reto. Una app desconocida no llega a Google.
router.get('/google', (req, res, next) => {
  req.deApp = leerApp(req.query);
  if (req.deApp === false) return res.redirect(vueltaConError(null, 'google_auth_failed'));
  next();
});
router.get('/google/callback', (req, res, next) => {
  req.deApp = passport.appDeLaVuelta(req);
  next();
});

// Sin credenciales de Google se vuelve al inicio de sesión con un aviso
router.get(['/google', '/google/callback'], (req, res, next) => {
  if (passport.googleActivo) return next();
  res.redirect(vueltaConError(req.deApp, 'google_no_configurado'));
});

// Ruta para iniciar autenticación con Google
router.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
  })
);

// Callback de Google
router.get(
  '/google/callback',
  (req, res, next) => passport.authenticate('google', {
    session: false,
    failureRedirect: vueltaConError(req.deApp, 'google_auth_failed'),
  })(req, res, next),
  googleController.callback
);

router.post('/google/exchange', googleController.exchange);

module.exports = router;
