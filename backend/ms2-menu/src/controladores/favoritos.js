const pool = require('../configuracion/base-de-datos');
const { EN_VENTA, AGOTADO } = require('../servicios/productos-en-venta');

// Obtener todos los favoritos del usuario CON datos del producto
const getUserFavorites = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;

    const result = await pool.query(
      `SELECT
        f.id as favorite_id,
        f.created_at,
        p.*,
        r.name as restaurant_name,
        (${EN_VENTA} AND NOT ${AGOTADO}) as is_available
       FROM favorites f
       INNER JOIN products p ON f.product_id = p.id
       INNER JOIN restaurants r ON r.id = p.restaurant_id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`,
      [user_id]
    );

    res.json({
      success: true,
      favorites: result.rows
    });
  } catch (error) {
    console.error('❌ [Favorites] Error:', error.message);
    res.status(500).json({ error: 'Error al obtener favoritos' });
  }
};

// Agregar producto a favoritos
const addFavorite = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;
    const { product_id } = req.params;

    // Verificar que el producto existe
    const productExists = await pool.query(
      'SELECT id FROM products WHERE id = $1',
      [product_id]
    );

    if (productExists.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    // Intentar insertar (puede fallar si ya existe por el UNIQUE constraint)
    try {
      const result = await pool.query(
        `INSERT INTO favorites (user_id, product_id)
         VALUES ($1, $2)
         RETURNING *`,
        [user_id, product_id]
      );

      res.status(201).json({
        success: true,
        favorite: result.rows[0]
      });
    } catch (insertError) {
      // Si ya existe, no es error, simplemente informar
      if (insertError.code === '23505') { // unique_violation
        return res.status(200).json({
          success: true,
          message: 'Producto ya estaba en favoritos'
        });
      }
      throw insertError;
    }
  } catch (error) {
    console.error('❌ [Favorites] Error:', error.message);
    res.status(500).json({ error: 'Error al agregar favorito' });
  }
};

// Eliminar producto de favoritos
const removeFavorite = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;
    const { product_id } = req.params;

    const result = await pool.query(
      'DELETE FROM favorites WHERE user_id = $1 AND product_id = $2 RETURNING *',
      [user_id, product_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Favorito no encontrado' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('❌ [Favorites] Error:', error.message);
    res.status(500).json({ error: 'Error al eliminar favorito' });
  }
};

// Verificar si un producto es favorito (útil para el toggle)
const isFavorite = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;
    const { product_id } = req.params;

    const result = await pool.query(
      'SELECT id FROM favorites WHERE user_id = $1 AND product_id = $2',
      [user_id, product_id]
    );

    res.json({
      success: true,
      isFavorite: result.rows.length > 0
    });
  } catch (error) {
    console.error('❌ [Favorites] Error:', error.message);
    res.status(500).json({ error: 'Error al verificar favorito' });
  }
};

module.exports = {
  getUserFavorites,
  addFavorite,
  removeFavorite,
  isFavorite
};
