const pool = require('../configuracion/base-de-datos');
const { leerDisponibilidad } = require('./productos');

// Un extra es del restaurante de su producto. El número es la posición de req.alcance en la consulta.
const DE_SU_PRODUCTO = (n) => `product_id IN (SELECT id FROM products WHERE $${n}::uuid IS NULL OR restaurant_id = $${n})`;
const PRECIO_MAXIMO = 999;

// ============================================
// ADMIN: OBTENER EXTRAS DE UN PRODUCTO (incluye no disponibles)
// ============================================
const getProductExtrasAdmin = async (req, res) => {
  try {
    const { productId } = req.params;

    const { rowCount } = await pool.query('SELECT 1 FROM products WHERE id::text = $1 AND ($2::uuid IS NULL OR restaurant_id = $2)', [productId, req.alcance]);
    if (rowCount === 0) return res.status(404).json({ error: 'Producto no encontrado' });

    const result = await pool.query(
      `SELECT id, name, price, is_available, COALESCE(sold_out_until > NOW(), false) as sold_out, sold_out_until, created_at
       FROM product_extras
       WHERE product_id = $1 AND ${DE_SU_PRODUCTO(2)}
       ORDER BY name ASC`,
      [productId, req.alcance]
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

    if (!(parseFloat(price) >= 0 && parseFloat(price) <= PRECIO_MAXIMO)) {
      return res.status(400).json({ error: `El precio debe estar entre 0 y ${PRECIO_MAXIMO}` });
    }

    const result = await pool.query(
      `INSERT INTO product_extras (product_id, name, price, is_available)
       SELECT id, $2, $3, $4 FROM products WHERE id = $1 AND ($5::uuid IS NULL OR restaurant_id = $5)
       RETURNING *`,
      [productId, name.trim(), parseFloat(price), is_available !== false, req.alcance]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Producto no encontrado' });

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

    if (!(parseFloat(price) >= 0 && parseFloat(price) <= PRECIO_MAXIMO)) {
      return res.status(400).json({ error: `El precio debe estar entre 0 y ${PRECIO_MAXIMO}` });
    }

    const result = await pool.query(
      `UPDATE product_extras
       SET name = $1, price = $2, is_available = $3
       WHERE id = $4 AND ${DE_SU_PRODUCTO(5)}
       RETURNING *`,
      [name.trim(), parseFloat(price), is_available !== false, id, req.alcance]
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
      `DELETE FROM product_extras WHERE id = $1 AND ${DE_SU_PRODUCTO(2)} RETURNING *`,
      [id, req.alcance]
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

// Agotado hoy, sin fecha, o disponible otra vez
const setExtraStock = async (req, res) => {
  try {
    const opcion = await leerDisponibilidad(req.body.state, req.alcance);
    if (!opcion) return res.status(400).json({ error: 'Indica si está disponible, agotado hoy o agotado sin fecha' });
    const { rows: [extra] } = await pool.query(
      `UPDATE product_extras SET is_available = $3, sold_out_until = $4 WHERE id = $1 AND ${DE_SU_PRODUCTO(2)} RETURNING *`,
      [req.params.id, req.alcance, opcion.disponible, opcion.hasta]);
    if (!extra) return res.status(404).json({ error: 'Extra no encontrado' });
    res.json({ message: 'Disponibilidad actualizada', extra });
  } catch (error) {
    console.error('Error al cambiar disponibilidad:', error.message);
    res.status(500).json({ error: 'Error al cambiar disponibilidad' });
  }
};

module.exports = {
  setExtraStock,
  getProductExtrasAdmin,
  createExtra,
  updateExtra,
  deleteExtra
};
