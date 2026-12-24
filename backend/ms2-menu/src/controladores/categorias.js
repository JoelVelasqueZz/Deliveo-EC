const pool = require('../configuracion/base-de-datos');
const { PRIMER_RESTAURANTE } = require('../servicios/restaurantes');

// ============================================
// OBTENER TODAS LAS CATEGORÍAS
// ============================================
const getCategories = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT c.id, c.name, c.description, c.image_url, c.display_order, c.restaurant_id
       FROM categories c JOIN restaurants r ON r.id = c.restaurant_id
       WHERE c.is_active = true AND r.status = 'active'
       ORDER BY c.display_order ASC, c.name ASC`
    );

    res.json({
      categories: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener categorías:', error.message);
    res.status(500).json({ error: 'Error al obtener categorías' });
  }
};

// ============================================
// OBTENER CATEGORÍA POR ID
// ============================================
const getCategoryById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT c.id, c.name, c.description, c.image_url, c.display_order, c.restaurant_id
       FROM categories c JOIN restaurants r ON r.id = c.restaurant_id
       WHERE c.id = $1 AND c.is_active = true AND r.status = 'active'`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Categoría no encontrada' });
    }

    res.json({ category: result.rows[0] });

  } catch (error) {
    console.error('Error al obtener categoría:', error.message);
    res.status(500).json({ error: 'Error al obtener categoría' });
  }
};

// ============================================
// ADMIN: OBTENER TODAS LAS CATEGORÍAS (incluye inactivas)
// ============================================
const getAllCategoriesAdmin = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, description, image_url, display_order, is_active, created_at, restaurant_id
       FROM categories
       WHERE ($1::uuid IS NULL OR restaurant_id = $1)
       ORDER BY display_order ASC, name ASC`,
      [req.alcance]
    );

    res.json({
      categories: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener categorías:', error.message);
    res.status(500).json({ error: 'Error al obtener categorías' });
  }
};

// ============================================
// ADMIN: CREAR CATEGORÍA
// ============================================
const createCategory = async (req, res) => {
  try {
    const { name, description, image_url, display_order, is_active } = req.body;

    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'El nombre es requerido' });
    }

    const result = await pool.query(
      `INSERT INTO categories (restaurant_id, name, description, image_url, display_order, is_active)
       VALUES (COALESCE($6, ${PRIMER_RESTAURANTE}), $1, $2, $3, $4, $5)
       RETURNING *`,
      [name.trim(), description || null, image_url || null, display_order || 0, is_active !== false, req.alcance]
    );

    res.status(201).json({
      message: 'Categoría creada exitosamente',
      category: result.rows[0]
    });

  } catch (error) {
    console.error('Error al crear categoría:', error.message);
    res.status(500).json({ error: 'Error al crear categoría' });
  }
};

// ============================================
// ADMIN: ACTUALIZAR CATEGORÍA
// ============================================
const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, image_url, display_order, is_active } = req.body;

    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'El nombre es requerido' });
    }

    const result = await pool.query(
      `UPDATE categories
       SET name = $1, description = $2, image_url = $3, display_order = $4, is_active = $5
       WHERE id = $6 AND ($7::uuid IS NULL OR restaurant_id = $7)
       RETURNING *`,
      [name.trim(), description || null, image_url || null, display_order || 0, is_active !== false, id, req.alcance]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Categoría no encontrada' });
    }

    res.json({
      message: 'Categoría actualizada exitosamente',
      category: result.rows[0]
    });

  } catch (error) {
    console.error('Error al actualizar categoría:', error.message);
    res.status(500).json({ error: 'Error al actualizar categoría' });
  }
};

// ============================================
// ADMIN: ELIMINAR CATEGORÍA
// ============================================
const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar si hay productos en esta categoría
    const productsCheck = await pool.query(
      'SELECT COUNT(*) as count FROM products WHERE category_id = $1 AND ($2::uuid IS NULL OR restaurant_id = $2)',
      [id, req.alcance]
    );

    if (parseInt(productsCheck.rows[0].count) > 0) {
      return res.status(400).json({
        error: 'No se puede eliminar la categoría porque tiene productos asociados'
      });
    }

    const result = await pool.query(
      'DELETE FROM categories WHERE id = $1 AND ($2::uuid IS NULL OR restaurant_id = $2) RETURNING *',
      [id, req.alcance]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Categoría no encontrada' });
    }

    res.json({
      message: 'Categoría eliminada exitosamente',
      category: result.rows[0]
    });

  } catch (error) {
    console.error('Error al eliminar categoría:', error.message);
    res.status(500).json({ error: 'Error al eliminar categoría' });
  }
};

module.exports = {
  getCategories,
  getCategoryById,
  getAllCategoriesAdmin,
  createCategory,
  updateCategory,
  deleteCategory
};
