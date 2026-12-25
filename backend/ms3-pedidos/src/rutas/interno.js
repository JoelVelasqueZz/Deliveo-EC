// Lo que otros servicios pueden pedir a pedidos. No se publica en el gateway.
const express = require('express');
const router = express.Router();
const interno = require('../controladores/interno');
const { exigirClaveInterna, ruta } = require('../servicios/interno');

router.use(exigirClaveInterna);

router.get('/pedidos/:id', ruta(interno.pedidoPorId));
router.post('/pedidos/lote', ruta(interno.pedidosPorId));
router.get('/pedidos/:id/cobrable', ruta(interno.sePuedeCobrar));
router.get('/pedidos/:id/propina', ruta(interno.sePuedeDarPropina));
router.post('/pedidos/:id/reembolsar', ruta(interno.reembolsar));
router.post('/restaurantes/:id/suspendido', ruta(interno.restauranteSuspendido));
router.get('/calificaciones', ruta(interno.calificaciones));
router.post('/eventos', ruta(interno.recibirEvento));
router.get('/usuarios/:id/entregas-en-curso', ruta(interno.entregasEnCurso));
router.delete('/usuarios/:id', ruta(interno.olvidarUsuario));

module.exports = router;
