const express = require('express');
const router = express.Router();
const enVivo = require('../controladores/en-vivo');
const authMiddleware = require('../intermediarios/verificar-sesion');

router.use(authMiddleware);

router.get('/', enVivo.conectar);

module.exports = router;
