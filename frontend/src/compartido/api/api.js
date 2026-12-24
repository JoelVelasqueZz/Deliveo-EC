import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

// Crear instancia de axios
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Rutas que se usan sin sesión: un 401 aquí significa "datos incorrectos", no "sesión vencida"
const SIN_SESION = /^\/auth\/(login|register|logout|refresh-token|2fa\/verify|2fa\/generate|totp\/verify|google\/exchange|password-reset)/;

// Variable para controlar si se está refrescando el token
let isRefreshing = false;
// Cola de peticiones pendientes mientras se refresca el token
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });

  failedQueue = [];
};

// Interceptor para agregar access token en cada request
api.interceptors.request.use(
  (config) => {
    // CRÍTICO: Buscar token en ambos lugares (compatibilidad)
    const accessToken = localStorage.getItem('accessToken') || localStorage.getItem('token');

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor para manejar errores y auto-refresh de tokens
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Si el error es 401 y no es la ruta de refresh-token
    if (error.response?.status === 401 && !originalRequest._retry && !SIN_SESION.test(originalRequest.url)) {
      
      // Si ya estamos intentando refrescar el token
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(token => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axios(originalRequest);
          })
          .catch(err => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('refreshToken');

      if (!refreshToken) {
        // No hay refresh token, redirigir a login
        localStorage.removeItem('accessToken');
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        window.location.href = '/login';
        return Promise.reject(error);
      }

      try {
        
        // Intentar refrescar el token
        const response = await axios.post(`${API_BASE_URL}/auth/refresh-token`, {
          refreshToken
        });

        const { accessToken } = response.data;

        // Guardar nuevo access token EN AMBOS LUGARES
        localStorage.setItem('accessToken', accessToken);
        localStorage.setItem('token', accessToken);

        // Actualizar header de la petición original
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;

        // Procesar la cola de peticiones pendientes
        processQueue(null, accessToken);

        // IMPORTANTE: Limpiar la marca de retry antes de reintentar
        delete originalRequest._retry;

        // Reintentar la petición original
        return axios(originalRequest);

      } catch (refreshError) {
        console.error('❌ [API] Error al refrescar token:', refreshError?.message);
        
        // El refresh token también expiró o es inválido
        processQueue(refreshError, null);
        localStorage.removeItem('accessToken');
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // Error 403 - Sin permisos
    if (error.response?.status === 403) {
      console.error('❌ [API] Acceso denegado:', error.response.data.error);
    }

    return Promise.reject(error);
  }
);

export default api;