// Lo que otros servicios pueden preguntar sobre las cuentas. No se publica en el gateway.
const express = require('express');
const router = express.Router();
const interno = require('../controladores/interno');
const { exigirClaveInterna, ruta } = require('../servicios/interno');

router.use(exigirClaveInterna);

router.get('/usuarios/total', ruta(interno.contarUsuarios));
router.post('/usuarios/lote', ruta(interno.usuariosPorId));
router.post('/usuarios/buscar', ruta(interno.buscarUsuarios));
router.get('/usuarios/:id', ruta(interno.usuarioPorId));
router.get('/administradores', ruta(interno.administradores));
router.get('/restaurantes/:id/cuenta', ruta(interno.cuentaDeRestaurante));
router.get('/clientes', ruta(interno.clientes));

module.exports = router;
