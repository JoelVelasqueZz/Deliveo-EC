// Lo que cada restaurante administra de sí mismo. El restaurante sale de la cuenta (req.alcance).
const express = require('express');
const router = express.Router();
const restaurantes = require('../controladores/restaurantes');
const categorias = require('../controladores/categorias');
const productos = require('../controladores/productos');
const extras = require('../controladores/extras');
const authMiddleware = require('../intermediarios/verificar-sesion');
const { suRestaurante } = require('../intermediarios/alcance');
const { esUuid } = require('../servicios/interno');

router.use(authMiddleware, suRestaurante);
for (const parametro of ['id', 'productId']) {
  router.param(parametro, (req, res, next, valor) => (esUuid(valor) ? next() : res.status(404).json({ error: 'No encontrado' })));
}

// Ficha, horario, pausa y cocina ocupada
router.get('/profile', restaurantes.getMyRestaurant);
router.patch('/profile', restaurantes.updateMyRestaurant);
router.put('/hours', restaurantes.updateMyHours);
router.post('/pause', restaurantes.pauseMyRestaurant);
router.delete('/pause', restaurantes.resumeMyRestaurant);
router.post('/busy', restaurantes.setKitchenBusy);
router.delete('/busy', restaurantes.clearKitchenBusy);

// Menú
router.get('/categories', categorias.getAllCategoriesAdmin);
router.post('/categories', categorias.createCategory);
router.put('/categories/:id', categorias.updateCategory);
router.delete('/categories/:id', categorias.deleteCategory);
router.get('/products', productos.getAllProductsAdmin);
router.post('/products', productos.createProduct);
router.put('/products/:id', productos.updateProduct);
router.delete('/products/:id', productos.deleteProduct);
router.patch('/products/:id/availability', productos.toggleProductAvailability);
router.patch('/products/:id/stock', productos.setProductStock);
router.get('/products/:productId/extras', extras.getProductExtrasAdmin);
router.post('/products/:productId/extras', extras.createExtra);
router.put('/extras/:id', extras.updateExtra);
router.patch('/extras/:id/stock', extras.setExtraStock);
router.delete('/extras/:id', extras.deleteExtra);

module.exports = router;
