const pool = require('../config/database');

const TIPOS = ['visa', 'mastercard', 'amex', 'discover'];

// Deja una sola predeterminada. Si la tarjeta no es del usuario, no cambia nada.
// Solo escribe las filas que cambian: la tabla rechaza cualquier cambio en una tarjeta de años anteriores.
const hacerPredeterminada = async (id, user_id) => {
  await pool.query(
    `UPDATE saved_cards SET is_default = (id = $1)
     WHERE user_id = $2 AND is_default IS DISTINCT FROM (id = $1)
       AND EXISTS (SELECT 1 FROM saved_cards WHERE id = $1 AND user_id = $2)`,
    [id, user_id]
  );
  return (await pool.query('SELECT * FROM saved_cards WHERE id = $1 AND user_id = $2', [id, user_id])).rows[0];
};

const VENCIDA_PREDETERMINADA = 'Tu tarjeta predeterminada está vencida. Elimínala antes de elegir otra';
const responderError = (res, error, mensaje) => {
  console.error('❌ [Cards] Error:', error.message);
  if (error.code === '23514') return res.status(409).json({ error: VENCIDA_PREDETERMINADA });
  return res.status(500).json({ error: mensaje });
};

// Obtener todas las tarjetas del usuario
const getUserCards = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;

    const result = await pool.query(
      `SELECT * FROM saved_cards
       WHERE user_id = $1
       ORDER BY is_default DESC, created_at DESC`,
      [user_id]
    );

    res.json({
      success: true,
      cards: result.rows
    });
  } catch (error) {
    responderError(res, error, 'Error al obtener tarjetas');
  }
};

// Guardar nueva tarjeta (desde checkout)
const saveCard = async (req, res) => {
  try {
    const user_id = req.user.userId || req.user.id;
    const { card_type, last_four_digits, cardholder_name, expiry_month, expiry_year, is_default } = req.body;

    // Validaciones
    if (!card_type || !last_four_digits || !cardholder_name || !expiry_month || !expiry_year) {
      return res.status(400).json({ error: 'Todos los campos son requeridos' });
    }

    if (!/^\d{4}$/.test(last_four_digits)) {
      return res.status(400).json({ error: 'Últimos 4 dígitos inválidos' });
    }
    if (!TIPOS.includes(card_type) || typeof cardholder_name !== 'string' || !cardholder_name.trim() || cardholder_name.length > 255) {
      return res.status(400).json({ error: 'Datos de la tarjeta inválidos' });
    }

    // Validar mes (1-12)
    const month = parseInt(expiry_month);
    if (isNaN(month) || month < 1 || month > 12) {
      return res.status(400).json({ error: 'Mes de expiración inválido' });
    }

    // Validar vencimiento (sirve hasta el último día del mes)
    const year = parseInt(expiry_year);
    const hoy = new Date();
    if (isNaN(year) || year > hoy.getFullYear() + 20 || year * 12 + month < hoy.getFullYear() * 12 + hoy.getMonth() + 1) {
      return res.status(400).json({ error: 'La tarjeta está vencida o la fecha no es válida' });
    }

    // Si ya estaba guardada, se actualizan titular y vencimiento
    const existente = await pool.query(
      `UPDATE saved_cards SET cardholder_name = $4, expiry_month = $5, expiry_year = $6
       WHERE user_id = $1 AND last_four_digits = $2 AND card_type = $3
       RETURNING *`,
      [user_id, last_four_digits, card_type, cardholder_name.trim(), month, year]
    );
    if (existente.rows.length > 0) {
      const card = is_default === true ? await hacerPredeterminada(existente.rows[0].id, user_id) : existente.rows[0];
      return res.json({ success: true, message: 'Tarjeta ya guardada', card });
    }

    // La primera tarjeta queda como predeterminada
    const result = await pool.query(
      `INSERT INTO saved_cards (user_id, card_type, last_four_digits, cardholder_name, expiry_month, expiry_year, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, NOT EXISTS (SELECT 1 FROM saved_cards WHERE user_id = $1))
       RETURNING *`,
      [user_id, card_type, last_four_digits, cardholder_name.trim(), month, year]
    );
    const card = is_default === true ? await hacerPredeterminada(result.rows[0].id, user_id) : result.rows[0];

    res.status(201).json({ success: true, card });
  } catch (error) {
    responderError(res, error, 'Error al guardar tarjeta');
  }
};

// Marcar tarjeta como predeterminada
const setDefaultCard = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId || req.user.id;

    const card = await hacerPredeterminada(id, user_id);
    if (!card) {
      return res.status(404).json({ error: 'Tarjeta no encontrada' });
    }

    res.json({ success: true, card });
  } catch (error) {
    responderError(res, error, 'Error al establecer tarjeta predeterminada');
  }
};

// Eliminar tarjeta
const deleteCard = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId || req.user.id;

    const result = await pool.query(
      'DELETE FROM saved_cards WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Tarjeta no encontrada' });
    }

    res.json({ success: true });
  } catch (error) {
    responderError(res, error, 'Error al eliminar tarjeta');
  }
};

module.exports = {
  getUserCards,
  saveCard,
  setDefaultCard,
  deleteCard
};
