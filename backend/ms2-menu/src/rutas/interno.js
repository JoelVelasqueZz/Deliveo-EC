// Lo que otros servicios pueden pedir al menú. No se publica en el gateway.
const express = require('express');
const router = express.Router();
const interno = require('../controladores/interno');
const { exigirClaveInterna, ruta } = require('../servicios/interno');

router.use(exigirClaveInterna);

router.post('/productos/consulta', ruta(interno.consultarProductos));
router.get('/restaurantes', ruta(interno.restaurantes));
router.post('/restaurantes/consulta', ruta(interno.consultarRestaurantes));
router.get('/categorias', ruta(interno.categorias));
router.get('/categorias/:id/productos', ruta(interno.productosDeCategoria));
router.delete('/usuarios/:id', ruta(interno.olvidarUsuario));

module.exports = router;
