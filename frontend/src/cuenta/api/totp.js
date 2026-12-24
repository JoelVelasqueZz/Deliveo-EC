import api from '../../compartido/api/api';

const totpService = {
  /**
   * Inicia la configuración de TOTP (genera SECRET y QR)
   */
  setupTotp: async () => {
    const response = await api.post('/auth/totp/setup');
    return response.data;
  },

  /**
   * Activa TOTP después de verificar el código
   */
  enableTotp: async (code, secret, permiso) => {
    const response = await api.post('/auth/totp/enable', {
      code,
      secret,
      permiso
    });
    return response.data;
  },

  /**
   * Verifica un código TOTP durante el login
   */
  verifyTotp: async (challengeId, code) => {
    const response = await api.post('/auth/totp/verify', {
      challengeId,
      code
    });
    return response.data;
  }
};

export default totpService;
