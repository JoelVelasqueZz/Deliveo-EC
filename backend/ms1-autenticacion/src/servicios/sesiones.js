const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const pool = require('../configuracion/base-de-datos');

const generateAccessToken = (user) => jwt.sign(
  { userId: user.id, email: user.email, role: user.role },
  process.env.JWT_SECRET,
  { expiresIn: '15m' }
);

const datosPublicos = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  phone: user.phone,
  role: user.role,
  created_at: user.created_at
});

// Único lugar donde se abre una sesión. Solo se llama cuando ya se superaron todos los pasos.
const abrirSesion = async (user, req) => {
  const refreshToken = crypto.randomBytes(64).toString('hex');
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token, expires_at, device_info, ip_address)
     VALUES ($1, $2, NOW() + INTERVAL '7 days', $3, $4)`,
    [user.id, refreshToken, (req.headers['user-agent'] || 'Unknown').slice(0, 500), (req.ip || 'Unknown').slice(0, 45)]
  );
  await pool.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [user.id]);

  const accessToken = generateAccessToken(user);
  return {
    success: true,
    token: accessToken, // Alias para compatibilidad
    accessToken,
    refreshToken,
    user: datosPublicos(user)
  };
};

module.exports = { abrirSesion, generateAccessToken, datosPublicos };
