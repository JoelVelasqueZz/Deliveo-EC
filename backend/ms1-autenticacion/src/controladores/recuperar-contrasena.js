const bcrypt = require('bcrypt');
const crypto = require('crypto');
const pool = require('../configuracion/base-de-datos');
const correo = require('../servicios/correos-cuenta');
const crearLimite = require('../servicios/limites');

const solicitudesPorCorreo = crearLimite(3, 15);
// En la base se guarda solo la huella: leer la tabla no sirve para cambiar una contraseña.
const huella = (token) => crypto.createHash('sha256').update(token).digest('hex');

const prepararRecuperacion = async (email) => {
  if (solicitudesPorCorreo.superado(email)) return;
  solicitudesPorCorreo.sumar(email);

  const { rows } = await pool.query(
    'SELECT id, email, name FROM users WHERE email = $1 AND is_active = true',
    [email]
  );
  if (rows.length === 0) return;
  const user = rows[0];

  const token = crypto.randomBytes(32).toString('hex');
  await pool.query(
    'UPDATE password_reset_tokens SET is_used = true WHERE user_id = $1 AND is_used = false',
    [user.id]
  );
  await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
    [user.id, huella(token)]
  );
  await correo.enviarRecuperacion(user.email, user.name || 'Usuario', `${process.env.FRONTEND_URL}/reset-password?token=${token}`);
};

const passwordResetController = {
  /**
   * Solicitar recuperación de contraseña
   * POST /api/auth/password-reset/request
   * Body: { email }
   */
  requestPasswordReset: (req, res) => {
    const { email } = req.body;
    if (typeof email !== 'string' || !email) {
      return res.status(400).json({ error: 'Email es requerido' });
    }

    // Se responde lo mismo, y sin esperar, exista o no la cuenta.
    prepararRecuperacion(email.trim().toLowerCase())
      .catch((error) => console.error('Error al preparar la recuperación de contraseña:', error.message));
    res.json({
      success: true,
      message: 'Si el email existe, recibirás instrucciones para recuperar tu contraseña'
    });
  },

  /**
   * Verificar si un token es válido
   * POST /api/auth/password-reset/verify
   * Body: { token }
   */
  verifyToken: async (req, res) => {
    try {
      const { token } = req.body;
      const { rows } = await pool.query(
        `SELECT u.email
         FROM password_reset_tokens prt
         JOIN users u ON prt.user_id = u.id
         WHERE prt.token = $1 AND prt.is_used = false AND prt.expires_at > NOW() AND u.is_active = true`,
        [huella(String(token))]
      );
      if (rows.length === 0) {
        return res.status(400).json({ error: 'Token inválido o expirado' });
      }
      res.json({ success: true, email: rows[0].email });
    } catch (error) {
      console.error('Error al verificar token de recuperación:', error.message);
      res.status(500).json({ error: 'Error al verificar token' });
    }
  },

  /**
   * Restablecer contraseña
   * POST /api/auth/password-reset/reset
   * Body: { token, newPassword }
   */
  resetPassword: async (req, res) => {
    const { token, newPassword } = req.body;
    if (typeof token !== 'string' || typeof newPassword !== 'string' || !token || !newPassword) {
      return res.status(400).json({ error: 'Token y nueva contraseña son requeridos' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const client = await pool.connect();
    try {
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await client.query('BEGIN');
      // Comprobar y gastar el token en una sola operación: no se puede usar dos veces.
      const { rows } = await client.query(
        `UPDATE password_reset_tokens SET is_used = true
         WHERE token = $1 AND is_used = false AND expires_at > NOW()
         RETURNING user_id`,
        [huella(token)]
      );
      if (rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Token inválido o expirado' });
      }
      await client.query(
        'UPDATE users SET password_hash = $1, has_password = true, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [passwordHash, rows[0].user_id]
      );
      // Quien tuviera una sesión abierta la pierde.
      await client.query(
        'UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1 AND is_revoked = false',
        [rows[0].user_id]
      );
      await client.query('COMMIT');
      res.json({ success: true, message: 'Contraseña actualizada exitosamente' });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error al restablecer contraseña:', error.message);
      res.status(500).json({ error: 'Error al restablecer contraseña' });
    } finally {
      client.release();
    }
  }
};

module.exports = passwordResetController;
