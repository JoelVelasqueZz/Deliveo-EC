import api from './api';

// Guardar tanto 'token' como 'accessToken' para compatibilidad
const guardarSesion = (data) => {
  const token = data.accessToken || data.token;
  if (!token) return; // falta el segundo paso
  localStorage.setItem('token', token);
  localStorage.setItem('accessToken', token);
  localStorage.setItem('refreshToken', data.refreshToken);
  localStorage.setItem('user', JSON.stringify(data.user));
};

export const authService = {
  guardarSesion,

  // Registro
  register: async (userData) => {
    const response = await api.post('/auth/register', userData);
    guardarSesion(response.data);
    return response.data;
  },

  // Login. Si la cuenta usa dos pasos, devuelve requiresTwoFactor en vez de la sesión.
  login: async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    guardarSesion(response.data);
    return response.data;
  },

  // Canjear el código de un solo uso que deja Google en la URL
  loginWithGoogle: async (code) => {
    const response = await api.post('/auth/google/exchange', { code });
    return response.data;
  },

  // Logout
  logout: async () => {
    try {

      // Intentar notificar al backend (opcional)
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          await api.post('/auth/logout', { refreshToken });
        } catch (error) {
          console.error('Error al hacer logout en backend:', error?.message);
        }
      }
    } catch (error) {
      console.error('Error al hacer logout:', error?.message);
    } finally {
      // CRÍTICO: Limpiar TODOS los tokens
      localStorage.removeItem('token');
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
    }
  },

  // Refresh Access Token
  refreshAccessToken: async () => {
    try {
      const refreshToken = localStorage.getItem('refreshToken');

      if (!refreshToken) {
        throw new Error('No hay refresh token disponible');
      }

      const response = await api.post('/auth/refresh-token', { refreshToken });

      if (response.data.accessToken) {
        // CRÍTICO: Guardar en AMBOS lugares para compatibilidad
        localStorage.setItem('accessToken', response.data.accessToken);
        localStorage.setItem('token', response.data.accessToken);

        // Actualizar usuario por si cambió algo
        if (response.data.user) {
          localStorage.setItem('user', JSON.stringify(response.data.user));
        }

        return response.data.accessToken;
      }

      throw new Error('No se recibió nuevo access token');
    } catch (error) {
      console.error('❌ [Auth] Error al refrescar token:', error?.message);
      throw error;
    }
  },

  // Obtener perfil
  getProfile: async () => {
    const response = await api.get('/auth/profile');
    return response.data;
  },

  // Actualizar perfil
  updateProfile: async (userData) => {
    const response = await api.patch('/auth/profile', userData);
    return response.data;
  },

  // Obtener usuario actual
  getCurrentUser: () => {
    try {
      return JSON.parse(localStorage.getItem('user'));
    } catch {
      return null; // dato dañado: se trata como si no hubiera sesión
    }
  },

  // Obtener access token
  getAccessToken: () => {
    return localStorage.getItem('accessToken') || localStorage.getItem('token');
  },

  // Obtener token (alias)
  getToken: () => {
    return localStorage.getItem('token') || localStorage.getItem('accessToken');
  },

  // Obtener refresh token
  getRefreshToken: () => {
    return localStorage.getItem('refreshToken');
  },

  // Verificar si está autenticado
  isAuthenticated: () => {
    return !!(localStorage.getItem('token') || localStorage.getItem('accessToken'));
  }
};