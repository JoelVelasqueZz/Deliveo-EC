const pool = require('../configuracion/base-de-datos');
const dosPasos = require('../servicios/dos-pasos');
const { abrirSesion } = require('../servicios/sesiones');
const { responderError } = require('../servicios/error-api');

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

// Enviar un código para confirmar la identidad (solo cuentas de Google sin contraseña propia)
const createConfirmationCode = async (req, res) => {
  try {
    res.json({ success: true, ...(await dosPasos.pedirCodigoDeConfirmacion(req.user.userId)) });
  } catch (error) {
    responderError(res, error, 'Error al pedir el código de confirmación', 'Error al generar código de verificación');
  }
};

// Confirmar la identidad. Body: { password } o { challengeId, code }
const confirmIdentity = async (req, res) => {
  try {
    res.json({ success: true, permiso: await dosPasos.confirmar(req.user.userId, req.body) });
  } catch (error) {
    responderError(res, error, 'Error al confirmar la identidad', 'Error al confirmar tu identidad');
  }
};

// Habilitar los dos pasos por correo, o deshabilitarlos. Body: { enabled, method, permiso }
// Si ya están activos hace falta el permiso de confirmIdentity.
// La app de autenticación se activa en /totp/enable, que comprueba un código primero.
const toggleTwoFactor = async (req, res) => {
  try {
    const { enabled, method = 'email', permiso } = req.body;
    if (typeof enabled !== 'boolean' || (enabled && method !== 'email')) {
      return res.status(400).json({ error: 'Configuración de 2FA inválida' });
    }
    await dosPasos.exigirPermiso(req.user.userId, permiso);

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
      'SELECT two_factor_enabled, two_factor_method, google_id, has_password FROM users WHERE id = $1',
      [req.user.userId]
    );
    res.json({
      success: true,
      enabled: rows[0]?.two_factor_enabled || false,
      method: rows[0]?.two_factor_method || null,
      codigoDisponible: dosPasos.puedeUsarCodigo(rows[0]),
      tieneContrasena: rows[0]?.has_password ?? null
    });
  } catch (error) {
    responderError(res, error, 'Error al obtener estado de 2FA', 'Error al obtener estado de 2FA');
  }
};

module.exports = {
  createTwoFactorCode,
  verifyTwoFactorCode,
  createConfirmationCode,
  confirmIdentity,
  toggleTwoFactor,
  getTwoFactorStatus
};
