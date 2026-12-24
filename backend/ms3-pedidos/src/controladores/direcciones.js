const pool = require('../configuracion/base-de-datos');

const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '');

// Limpia y comprueba los datos; los máximos son los de la tabla
const leerDireccion = (body) => {
  const d = {
    street: texto(body.street), city: texto(body.city),
    postal_code: texto(body.postal_code), reference: texto(body.reference)
  };
  if (!d.street || !d.city) return { error: 'Calle y ciudad son requeridos' };
  if (d.street.length > 255 || d.city.length > 100 || d.postal_code.length > 20 || d.reference.length > 255) {
    return { error: 'La dirección es demasiado larga' };
  }
  return d;
};

// Deja una sola predeterminada. Si la dirección no es del usuario, no cambia nada.
const hacerPredeterminada = async (id, user_id) => {
  const result = await pool.query(
    `UPDATE addresses SET is_default = (id = $1)
     WHERE user_id = $2 AND EXISTS (SELECT 1 FROM addresses WHERE id = $1 AND user_id = $2)
     RETURNING *`,
    [id, user_id]
  );
  return result.rows.find((fila) => fila.id === id);
};

// Obtener todas las direcciones del usuario
const getUserAddresses = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;

    const result = await pool.query(
      `SELECT * FROM addresses
       WHERE user_id = $1
       ORDER BY is_default DESC, created_at DESC`,
      [user_id]
    );

    res.json({
      success: true,
      addresses: result.rows
    });
  } catch (error) {
    console.error('❌ [Addresses] Error:', error.message);
    res.status(500).json({ error: 'Error al obtener direcciones' });
  }
};

// Crear nueva dirección
const createAddress = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;
    const d = leerDireccion(req.body);
    if (d.error) return res.status(400).json({ error: d.error });

    const result = await pool.query(
      `INSERT INTO addresses (user_id, street, city, postal_code, reference)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [user_id, d.street, d.city, d.postal_code, d.reference]
    );
    const address = req.body.is_default === true
      ? await hacerPredeterminada(result.rows[0].id, user_id)
      : result.rows[0];

    res.status(201).json({ success: true, address });
  } catch (error) {
    console.error('❌ [Addresses] Error:', error.message);
    res.status(500).json({ error: 'Error al crear dirección' });
  }
};

// Actualizar dirección
const updateAddress = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId || req.user.id;
    const d = leerDireccion(req.body);
    if (d.error) return res.status(400).json({ error: d.error });

    const result = await pool.query(
      `UPDATE addresses
       SET street = $1, city = $2, postal_code = $3, reference = $4, is_default = COALESCE($5, is_default)
       WHERE id = $6 AND user_id = $7
       RETURNING *`,
      [d.street, d.city, d.postal_code, d.reference, req.body.is_default === false ? false : null, id, user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Dirección no encontrada' });
    }

    const address = req.body.is_default === true ? await hacerPredeterminada(id, user_id) : result.rows[0];
    res.json({ success: true, address });
  } catch (error) {
    console.error('❌ [Addresses] Error:', error.message);
    res.status(500).json({ error: 'Error al actualizar dirección' });
  }
};

// Marcar dirección como predeterminada
const setDefaultAddress = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId || req.user.id;

    const address = await hacerPredeterminada(id, user_id);
    if (!address) {
      return res.status(404).json({ error: 'Dirección no encontrada' });
    }

    res.json({ success: true, address });
  } catch (error) {
    console.error('❌ [Addresses] Error:', error.message);
    res.status(500).json({ error: 'Error al establecer dirección predeterminada' });
  }
};

// Eliminar dirección
const deleteAddress = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId || req.user.id;

    const result = await pool.query(
      'DELETE FROM addresses WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Dirección no encontrada' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('❌ [Addresses] Error:', error.message);
    res.status(500).json({ error: 'Error al eliminar dirección' });
  }
};

module.exports = {
  getUserAddresses,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress
};
