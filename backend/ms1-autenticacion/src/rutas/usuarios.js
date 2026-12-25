const express = require('express');
const router = express.Router();
const userController = require('../controladores/usuarios');
const cuentasRestaurante = require('../controladores/cuentas-restaurante');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { isAdmin } = require('../intermediarios/verificar-rol');
const { exigirUuid } = require('../servicios/interno');

exigirUuid(router, 'id');

// ============================================
// RUTAS DE GESTIÓN DE USUARIOS (Solo Admin)
// ============================================

// Obtener estadísticas generales de usuarios
// Cuentas de restaurante (antes de /:id)
router.get('/restaurant-accounts', authMiddleware, isAdmin, cuentasRestaurante.getRestaurantAccounts);
router.post('/restaurant-accounts', authMiddleware, isAdmin, cuentasRestaurante.createRestaurantAccount);
router.post('/restaurant-accounts/:id/invitation', authMiddleware, isAdmin, cuentasRestaurante.resendInvitation);

router.get('/stats', authMiddleware, isAdmin, userController.getUserStats);

// Obtener todos los usuarios (con filtros y paginación)
router.get('/', authMiddleware, isAdmin, userController.getAllUsers);

// Obtener usuario por ID (con estadísticas de pedidos)
router.get('/:id', authMiddleware, isAdmin, userController.getUserById);

// Obtener estadísticas de pedidos de un usuario
router.get('/:id/stats', authMiddleware, isAdmin, userController.getUserOrderStats);

// Cambiar rol de usuario
router.patch('/:id/role', authMiddleware, isAdmin, userController.changeUserRole);

// Activar/Desactivar usuario
router.patch('/:id/status', authMiddleware, isAdmin, userController.toggleUserStatus);

// Eliminar usuario
router.delete('/:id', authMiddleware, isAdmin, userController.deleteUser);

module.exports = router;
