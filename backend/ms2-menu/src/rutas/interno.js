// Lo que otros servicios pueden pedir al menú. No se publica en el gateway.
const express = require('express');
const router = express.Router();
const pool = require('../configuracion/base-de-datos');
const { exigirClaveInterna, ruta, rechazar, esUuid } = require('../servicios/interno');

router.use(exigirClaveInterna);

// Productos y extras por id. "disponible" es la misma regla que ve el cliente en el menú.
router.post('/productos/consulta', ruta(async (req) => {
  const { productos = [], extras = [] } = req.body;
  if (![productos, extras].every((lista) => Array.isArray(lista) && lista.every(esUuid))) throw rechazar(400, 'Identificadores inválidos');
  const [p, e] = await Promise.all([
    pool.query(
      `SELECT p.id, p.restaurant_id, p.name, p.price, p.preparation_time, c.name AS category_name,
              (p.is_available AND COALESCE(c.is_active, true)) AS disponible
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ANY($1::uuid[])`, [productos]),
    pool.query('SELECT id, product_id, name, price, is_available AS disponible FROM product_extras WHERE id = ANY($1::uuid[])', [extras])
  ]);
  return { productos: p.rows, extras: e.rows };
}));

router.get('/categorias', ruta(async () => {
  const { rows } = await pool.query('SELECT id, name FROM categories ORDER BY name ASC');
  return { categorias: rows };
}));

router.get('/categorias/:id/productos', ruta(async (req) => {
  if (!esUuid(req.params.id)) return { ids: [] };
  const { rows } = await pool.query('SELECT id FROM products WHERE category_id = $1', [req.params.id]);
  return { ids: rows.map((p) => p.id) };
}));

// Se elimina la cuenta en ms1-autenticacion
router.delete('/usuarios/:id', ruta(async (req) => {
  await pool.query('DELETE FROM favorites WHERE user_id = $1', [req.params.id]);
}));

module.exports = router;
