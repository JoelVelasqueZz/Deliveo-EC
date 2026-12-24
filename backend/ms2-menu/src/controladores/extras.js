const pool = require('../configuracion/base-de-datos');

// ============================================
// ADMIN: OBTENER EXTRAS DE UN PRODUCTO (incluye no disponibles)
// ============================================
const getProductExtrasAdmin = async (req, res) => {
  try {
    const { productId } = req.params;

    const result = await pool.query(
      `SELECT id, name, price, is_available, created_at
       FROM product_extras
       WHERE product_id = $1
       ORDER BY name ASC`,
      [productId]
    );

    res.json({
      extras: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener extras:', error.message);
    res.status(500).json({ error: 'Error al obtener extras' });
  }
};

// ============================================
// ADMIN: CREAR EXTRA
// ============================================
const createExtra = async (req, res) => {
  try {
    const { productId } = req.params;
    const { name, price, is_available } = req.body;

    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'El nombre es requerido' });
    }

    if (!(parseFloat(price) >= 0)) {
      return res.status(400).json({ error: 'El precio debe ser mayor o igual a 0' });
    }

    const result = await pool.query(
      `INSERT INTO product_extras (product_id, name, price, is_available)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [productId, name.trim(), parseFloat(price), is_available !== false]
    );

    res.status(201).json({
      message: 'Extra creado exitosamente',
      extra: result.rows[0]
    });

  } catch (error) {
    console.error('Error al crear extra:', error.message);
    res.status(500).json({ error: 'Error al crear extra' });
  }
};

// ============================================
// ADMIN: ACTUALIZAR EXTRA
// ============================================
const updateExtra = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, price, is_available } = req.body;

    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'El nombre es requerido' });
    }

    if (!(parseFloat(price) >= 0)) {
      return res.status(400).json({ error: 'El precio debe ser mayor o igual a 0' });
    }

    const result = await pool.query(
      `UPDATE product_extras
       SET name = $1, price = $2, is_available = $3
       WHERE id = $4
       RETURNING *`,
      [name.trim(), parseFloat(price), is_available !== false, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Extra no encontrado' });
    }

    res.json({
      message: 'Extra actualizado exitosamente',
      extra: result.rows[0]
    });

  } catch (error) {
    console.error('Error al actualizar extra:', error.message);
    res.status(500).json({ error: 'Error al actualizar extra' });
  }
};

// ============================================
// ADMIN: ELIMINAR EXTRA
// ============================================
const deleteExtra = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      'DELETE FROM product_extras WHERE id = $1 RETURNING *',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Extra no encontrado' });
    }

    res.json({
      message: 'Extra eliminado exitosamente',
      extra: result.rows[0]
    });

  } catch (error) {
    console.error('Error al eliminar extra:', error.message);
    res.status(500).json({ error: 'Error al eliminar extra' });
  }
};

module.exports = {
  getProductExtrasAdmin,
  createExtra,
  updateExtra,
  deleteExtra
};
