const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const pool = require('../configuracion/base-de-datos');
const dosPasos = require('../servicios/dos-pasos');
const { abrirSesion } = require('../servicios/sesiones');
const { responderError } = require('../servicios/error-api');

const totpController = {
  /**
   * Genera un nuevo SECRET y QR Code para TOTP
   * POST /api/auth/totp/setup
   */
  setupTotp: async (req, res) => {
    try {
      const userId = req.user.userId;

      // Obtener datos del usuario
      const userResult = await pool.query(
        'SELECT email, name FROM users WHERE id = $1',
        [userId]
      );

      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'Usuario no encontrado' });
      }

      const user = userResult.rows[0];

      // Generar SECRET único para este usuario
      const secret = speakeasy.generateSecret({
        name: `Tu Comida Online (${user.email})`,
        issuer: 'Tu Comida Online',
        length: 32
      });

      // Generar QR Code
      const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

      // Devolver SECRET y QR (el SECRET se guardará cuando el usuario verifique)
      res.json({
        secret: secret.base32,
        qrCode: qrCodeUrl,
        manualEntry: secret.base32 // Por si no puede escanear QR
      });

    } catch (error) {
      console.error('[TOTP] Error en setup:', error.message);
      res.status(500).json({ error: 'Error al configurar TOTP' });
    }
  },

  /**
   * Verifica un código TOTP y activa TOTP para el usuario
   * POST /api/auth/totp/enable
   * Body: { code, secret, permiso }. El permiso solo hace falta si ya había dos pasos.
   */
  enableTotp: async (req, res) => {
    try {
      const userId = req.user.userId;
      const { code, secret, permiso } = req.body;

      if (typeof code !== 'string' || typeof secret !== 'string' || !/^[A-Z2-7]{32,}$/.test(secret)) {
        return res.status(400).json({ error: 'Código inválido' });
      }

      // Verificar el código con el SECRET temporal
      const verified = speakeasy.totp.verify({
        secret: secret,
        encoding: 'base32',
        token: code,
        window: 2 // Permite 1 minuto de margen (2 ventanas de 30s)
      });

      if (!verified) {
        return res.status(400).json({ error: 'Código inválido' });
      }

      await dosPasos.exigirPermiso(userId, permiso);

      // Guardar SECRET y activar TOTP
      await pool.query(
        `UPDATE users
         SET totp_secret = $1,
             two_factor_enabled = true,
             two_factor_method = 'totp'
         WHERE id = $2`,
        [secret, userId]
      );

      res.json({
        success: true,
        message: 'TOTP activado correctamente'
      });

    } catch (error) {
      responderError(res, error, '[TOTP] Error al activar', 'Error al activar TOTP');
    }
  },

  /**
   * Verifica un código TOTP durante el login y abre la sesión
   * POST /api/auth/totp/verify
   * Body: { challengeId, code }
   */
  verifyTotp: async (req, res) => {
    try {
      const user = await dosPasos.verificar(req.body.challengeId, 'totp', req.body.code);
      res.json(await abrirSesion(user, req));
    } catch (error) {
      responderError(res, error, 'Error al verificar TOTP', 'Error al verificar código');
    }
  },

  /**
   * Desactiva TOTP para el usuario
   * POST /api/auth/totp/disable
   * Body: { permiso }
   */
  disableTotp: async (req, res) => {
    try {
      const userId = req.user.userId;
      await dosPasos.exigirPermiso(userId, req.body.permiso);

      await pool.query(
        `UPDATE users
         SET totp_secret = NULL,
             two_factor_enabled = false,
             two_factor_method = NULL
         WHERE id = $1`,
        [userId]
      );

      res.json({
        success: true,
        message: 'TOTP desactivado correctamente'
      });

    } catch (error) {
      responderError(res, error, '[TOTP] Error al desactivar', 'Error al desactivar TOTP');
    }
  }
};

module.exports = totpController;
