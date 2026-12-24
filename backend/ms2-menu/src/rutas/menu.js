const express = require('express');
const router = express.Router();
const categorias = require('../controladores/categorias');
const productos = require('../controladores/productos');
const extras = require('../controladores/extras');
const authMiddleware = require('../intermediarios/verificar-sesion');
const adminMiddleware = require('../intermediarios/verificar-rol');

// ============================================
// RUTAS PÚBLICAS - CATEGORÍAS
// ============================================
router.get('/categories', categorias.getCategories);
router.get('/categories/:id', categorias.getCategoryById);

// ============================================
// RUTAS PÚBLICAS - PRODUCTOS
// ============================================
router.get('/products', productos.getProducts);
router.get('/products/search', productos.searchProducts);
router.get('/products/:id', productos.getProductById);
router.get('/categories/:categoryId/products', productos.getProductsByCategory);

// ============================================
// RUTAS ADMIN - CATEGORÍAS
// (Requieren autenticación y rol de admin)
// ============================================
router.get('/admin/categories', authMiddleware, adminMiddleware, categorias.getAllCategoriesAdmin);
router.post('/admin/categories', authMiddleware, adminMiddleware, categorias.createCategory);
router.put('/admin/categories/:id', authMiddleware, adminMiddleware, categorias.updateCategory);
router.delete('/admin/categories/:id', authMiddleware, adminMiddleware, categorias.deleteCategory);

// ============================================
// RUTAS ADMIN - PRODUCTOS
// (Requieren autenticación y rol de admin)
// ============================================
router.get('/admin/products', authMiddleware, adminMiddleware, productos.getAllProductsAdmin);
router.post('/admin/products', authMiddleware, adminMiddleware, productos.createProduct);
router.put('/admin/products/:id', authMiddleware, adminMiddleware, productos.updateProduct);
router.delete('/admin/products/:id', authMiddleware, adminMiddleware, productos.deleteProduct);
router.patch('/admin/products/:id/availability', authMiddleware, adminMiddleware, productos.toggleProductAvailability);

// ============================================
// RUTAS ADMIN - EXTRAS
// (Requieren autenticación y rol de admin)
// ============================================
router.get('/admin/products/:productId/extras', authMiddleware, adminMiddleware, extras.getProductExtrasAdmin);
router.post('/admin/products/:productId/extras', authMiddleware, adminMiddleware, extras.createExtra);
router.put('/admin/extras/:id', authMiddleware, adminMiddleware, extras.updateExtra);
router.delete('/admin/extras/:id', authMiddleware, adminMiddleware, extras.deleteExtra);

module.exports = router;
