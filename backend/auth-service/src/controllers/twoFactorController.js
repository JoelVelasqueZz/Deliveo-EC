const pool = require('../config/database');
const dosPasos = require('../servicios/dosPasos');
const { abrirSesion } = require('../servicios/sesiones');
const { responderError } = require('../servicios/errorApi');

// Reenviar el código por correo. Body: { challengeId }
const createTwoFactorCode = async (req, res) => {
  try {
    await dosPasos.reenviar(req.body.challengeId);
    res.json({ success: true, message: 'Código enviado' });
  } catch (error) {
    responderError(res, error, 'Error al reenviar el código', 'Error al generar código de verificación');
  }
};

// Verificar el código del correo y abrir la sesión. Body: { challengeId, code }
const verifyTwoFactorCode = async (req, res) => {
  try {
    const user = await dosPasos.verificar(req.body.challengeId, 'email', req.body.code);
    res.json(await abrirSesion(user, req));
  } catch (error) {
    responderError(res, error, 'Error al verificar el código', 'Error al verificar código');
  }
};

// Habilitar los dos pasos por correo, o deshabilitarlos.
// La app de autenticación se activa en /totp/enable, que comprueba un código primero.
const toggleTwoFactor = async (req, res) => {
  try {
    const { enabled, method = 'email' } = req.body;
    if (typeof enabled !== 'boolean' || (enabled && method !== 'email')) {
      return res.status(400).json({ error: 'Configuración de 2FA inválida' });
    }

    await pool.query(
      'UPDATE users SET two_factor_enabled = $1, two_factor_method = $2 WHERE id = $3',
      [enabled, 'email', req.user.userId]
    );

    res.json({
      success: true,
      message: enabled ? '2FA habilitado correctamente' : '2FA deshabilitado',
      enabled,
      method: 'email'
    });
  } catch (error) {
    responderError(res, error, 'Error al cambiar 2FA', 'Error al actualizar configuración de 2FA');
  }
};

// Obtener estado de 2FA del usuario
const getTwoFactorStatus = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT two_factor_enabled, two_factor_method FROM users WHERE id = $1',
      [req.user.userId]
    );
    res.json({
      success: true,
      enabled: rows[0]?.two_factor_enabled || false,
      method: rows[0]?.two_factor_method || null
    });
  } catch (error) {
    responderError(res, error, 'Error al obtener estado de 2FA', 'Error al obtener estado de 2FA');
  }
};

module.exports = {
  createTwoFactorCode,
  verifyTwoFactorCode,
  toggleTwoFactor,
  getTwoFactorStatus
};
