const express = require('express');
const router = express.Router();
const notificationController = require('../controladores/notificaciones');
const authMiddleware = require('../intermediarios/verificar-sesion');

router.use(authMiddleware);

router.get('/', notificationController.getUserNotifications);
router.patch('/:id/read', notificationController.markAsRead);
router.patch('/mark-all-read', notificationController.markAllAsRead);
router.delete('/:id', notificationController.deleteNotification);

module.exports = router;
