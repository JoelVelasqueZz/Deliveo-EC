const pool = require('../configuracion/base-de-datos');
const { PRIMER_RESTAURANTE } = require('../servicios/restaurantes');

// Lo que un cliente puede ver y pedir: ni productos agotados ni de categorías desactivadas
const EN_VENTA = 'p.is_available = true AND COALESCE(c.is_active, true)';

// ============================================
// OBTENER TODOS LOS PRODUCTOS (Solo disponibles para clientes)
// ============================================
const getProducts = async (req, res) => {
  try {
    const { category_id } = req.query;

    let query = `
      SELECT p.id, p.name, p.description, p.price, p.image_url,
             p.is_available, p.preparation_time, p.calories,
             c.id as category_id, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE ${EN_VENTA}
    `;
    const values = [];
    let paramCount = 1;

    // Filtrar por categoría si se proporciona
    if (category_id) {
      query += ` AND p.category_id = $${paramCount}`;
      values.push(category_id);
      paramCount++;
    }

    query += ' ORDER BY p.name ASC';

    const result = await pool.query(query, values);

    res.json({
      products: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener productos:', error.message);
    res.status(500).json({ error: 'Error al obtener productos' });
  }
};

// ============================================
// OBTENER PRODUCTO POR ID (con extras)
// ============================================
const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    // Obtener producto
    const productResult = await pool.query(
      `SELECT p.id, p.name, p.description, p.price, p.image_url, 
              p.is_available, p.preparation_time, p.calories,
              c.id as category_id, c.name as category_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = $1 AND ${EN_VENTA}`,
      [id]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const product = productResult.rows[0];

    // Obtener extras del producto
    const extrasResult = await pool.query(
      `SELECT id, name, price, is_available
       FROM product_extras
       WHERE product_id = $1 AND is_available = true
       ORDER BY name ASC`,
      [id]
    );

    product.extras = extrasResult.rows;

    res.json({ product });

  } catch (error) {
    console.error('Error al obtener producto:', error.message);
    res.status(500).json({ error: 'Error al obtener producto' });
  }
};

// ============================================
// OBTENER PRODUCTOS POR CATEGORÍA
// ============================================
const getProductsByCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;

    const result = await pool.query(
      `SELECT p.id, p.name, p.description, p.price, p.image_url, 
              p.is_available, p.preparation_time, p.calories
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.category_id = $1 AND ${EN_VENTA}
       ORDER BY p.name ASC`,
      [categoryId]
    );

    res.json({
      products: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener productos por categoría:', error.message);
    res.status(500).json({ error: 'Error al obtener productos' });
  }
};

// ============================================
// BUSCAR PRODUCTOS
// ============================================
const searchProducts = async (req, res) => {
  try {
    const { q } = req.query; // query string

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ 
        error: 'Debes proporcionar al menos 2 caracteres para buscar' 
      });
    }

    const searchTerm = `%${q.trim().toLowerCase()}%`;

    const result = await pool.query(
      `SELECT p.id, p.name, p.description, p.price, p.image_url, 
              p.is_available, p.preparation_time,
              c.id as category_id, c.name as category_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE (LOWER(p.name) LIKE $1 OR LOWER(p.description) LIKE $1)
       AND ${EN_VENTA}
       ORDER BY p.name ASC
       LIMIT 20`,
      [searchTerm]
    );

    res.json({
      products: result.rows,
      total: result.rows.length,
      query: q
    });

  } catch (error) {
    console.error('Error al buscar productos:', error.message);
    res.status(500).json({ error: 'Error al buscar productos' });
  }
};

// ============================================
// ADMIN: OBTENER TODOS LOS PRODUCTOS (incluye no disponibles)
// ============================================
const getAllProductsAdmin = async (req, res) => {
  try {
    const { category_id, search } = req.query;

    let query = `
      SELECT p.id, p.name, p.description, p.price, p.image_url,
             p.is_available, p.preparation_time, p.calories, p.created_at,
             c.id as category_id, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `;
    const values = [];
    let paramCount = 1;

    if (category_id) {
      query += ` AND p.category_id = $${paramCount}`;
      values.push(category_id);
      paramCount++;
    }

    if (search && search.trim().length > 0) {
      query += ` AND (LOWER(p.name) LIKE $${paramCount} OR LOWER(p.description) LIKE $${paramCount})`;
      values.push(`%${search.toLowerCase()}%`);
      paramCount++;
    }

    query += ' ORDER BY p.name ASC';

    const result = await pool.query(query, values);

    res.json({
      products: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener productos:', error.message);
    res.status(500).json({ error: 'Error al obtener productos' });
  }
};

// ============================================
// ADMIN: CREAR PRODUCTO
// ============================================
const createProduct = async (req, res) => {
  try {
    const { name, description, price, category_id, image_url, preparation_time, calories, is_available } = req.body;

    // Validaciones
    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'El nombre es requerido' });
    }

    if (!(parseFloat(price) > 0)) {
      return res.status(400).json({ error: 'El precio debe ser mayor a 0' });
    }

    if (!category_id) {
      return res.status(400).json({ error: 'La categoría es requerida' });
    }

    const result = await pool.query(
      `INSERT INTO products (restaurant_id, name, description, price, category_id, image_url, preparation_time, calories, is_available)
       VALUES (COALESCE((SELECT restaurant_id FROM categories WHERE id = $4), ${PRIMER_RESTAURANTE}), $1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        name.trim(),
        description || null,
        parseFloat(price),
        category_id,
        image_url || null,
        parseInt(preparation_time) || 15,
        parseInt(calories) || null,
        is_available !== false
      ]
    );

    res.status(201).json({
      message: 'Producto creado exitosamente',
      product: result.rows[0]
    });

  } catch (error) {
    console.error('Error al crear producto:', error.message);
    res.status(500).json({ error: 'Error al crear producto' });
  }
};

// ============================================
// ADMIN: ACTUALIZAR PRODUCTO
// ============================================
const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, price, category_id, image_url, preparation_time, calories, is_available } = req.body;

    // Validaciones
    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'El nombre es requerido' });
    }

    if (!(parseFloat(price) > 0)) {
      return res.status(400).json({ error: 'El precio debe ser mayor a 0' });
    }

    const result = await pool.query(
      `UPDATE products
       SET name = $1, description = $2, price = $3, category_id = $4, image_url = $5,
           preparation_time = $6, calories = $7, is_available = $8
       WHERE id = $9
       RETURNING *`,
      [
        name.trim(),
        description || null,
        parseFloat(price),
        category_id,
        image_url || null,
        parseInt(preparation_time) || 15,
        parseInt(calories) || null,
        is_available !== false,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    res.json({
      message: 'Producto actualizado exitosamente',
      product: result.rows[0]
    });

  } catch (error) {
    console.error('Error al actualizar producto:', error.message);
    res.status(500).json({ error: 'Error al actualizar producto' });
  }
};

// ============================================
// ADMIN: ELIMINAR PRODUCTO
// ============================================
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    // Eliminar extras asociados primero
    await pool.query('DELETE FROM product_extras WHERE product_id = $1', [id]);

    // Eliminar producto
    const result = await pool.query(
      'DELETE FROM products WHERE id = $1 RETURNING *',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    res.json({
      message: 'Producto eliminado exitosamente',
      product: result.rows[0]
    });

  } catch (error) {
    console.error('Error al eliminar producto:', error.message);
    res.status(500).json({ error: 'Error al eliminar producto' });
  }
};

// ============================================
// ADMIN: CAMBIAR DISPONIBILIDAD DE PRODUCTO
// ============================================
const toggleProductAvailability = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `UPDATE products
       SET is_available = NOT is_available
       WHERE id = $1
       RETURNING *`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    res.json({
      message: 'Disponibilidad actualizada exitosamente',
      product: result.rows[0]
    });

  } catch (error) {
    console.error('Error al cambiar disponibilidad:', error.message);
    res.status(500).json({ error: 'Error al cambiar disponibilidad' });
  }
};

module.exports = {
  getProducts,
  getProductById,
  getProductsByCategory,
  searchProducts,
  getAllProductsAdmin,
  createProduct,
  updateProduct,
  deleteProduct,
  toggleProductAvailability
};
