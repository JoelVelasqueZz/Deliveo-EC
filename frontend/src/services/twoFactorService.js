import api from './api';

const twoFactorService = {
  /**
   * Pide que el servidor envíe otro código al correo de la cuenta
   * @param {string} challengeId - Identificador que devolvió el login
   */
  resendCode: async (challengeId) => {
    const response = await api.post('/auth/2fa/generate', { challengeId });
    return response.data;
  },

  /**
   * Verifica el código y devuelve la sesión
   * @param {string} challengeId - Identificador que devolvió el login
   * @param {string} code - Código a verificar
   */
  verifyCode: async (challengeId, code) => {
    const response = await api.post('/auth/2fa/verify', { challengeId, code });
    return response.data;
  },

  /**
   * Obtiene el estado de 2FA del usuario
   */
  getStatus: async () => {
    const response = await api.get('/auth/2fa/status');
    return response.data;
  },

  /**
   * Activa o desactiva 2FA por correo
   * @param {boolean} enabled - true para activar, false para desactivar
   */
  toggle: async (enabled) => {
    const response = await api.post('/auth/2fa/toggle', { enabled, method: 'email' });
    return response.data;
  }
};

export default twoFactorService;
