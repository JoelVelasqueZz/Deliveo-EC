const jwt = require('jsonwebtoken');
const pool = require('../configuracion/base-de-datos');

// Cada servicio comprueba el token por su cuenta. No se confia en cabeceras como
// x-user-id: cualquiera que llegue al puerto podria inventarlas.
const authMiddleware = async (req, res, next) => {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'No se proporcionó token de autenticación' });
  }

  let datos;
  try {
    datos = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  try {
    // El rol y el estado se leen de la base: el token puede llevar un rol que ya se quitó.
    const { rows } = await pool.query('SELECT id, email, role, is_active, restaurant_id FROM users WHERE id = $1', [datos.userId]);
    if (rows.length === 0 || !rows[0].is_active) {
      return res.status(401).json({ error: 'Token inválido o expirado' });
    }
    req.user = { userId: rows[0].id, email: rows[0].email, role: rows[0].role, restaurantId: rows[0].restaurant_id };
    next();
  } catch (error) {
    console.error('Error al verificar autenticación:', error.message);
    res.status(500).json({ error: 'Error al verificar autenticación' });
  }
};

module.exports = authMiddleware;
