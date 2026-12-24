require('./configuracion/entorno');
const jwt = require('jsonwebtoken');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;
// Solo este equipo. Para abrir el gateway a la red hay que pedirlo con HOST en el .env.
const HOST = process.env.HOST || '127.0.0.1';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Configuración de servicios
const SERVICES = {
  auth: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  menu: process.env.MENU_SERVICE_URL || 'http://localhost:3002',
  orders: process.env.ORDER_SERVICE_URL || 'http://localhost:3003',
  payments: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3004'
};

app.use(helmet());

// CORS
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Registro de peticiones: nunca el cuerpo ni la query, que llevan contraseñas y códigos.
const ocultarTokens = (ruta) => ruta.replace(/[0-9a-f]{32,}/gi, '[oculto]');
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${ocultarTokens(req.path)}`);
  next();
});

// ==========================================
// LÍMITE DE INTENTOS POR IP
// ==========================================
const limite = (minutos, maximo, opciones = {}) => rateLimit({
  windowMs: minutos * 60 * 1000,
  limit: maximo,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' },
  ...opciones
});
app.use(['/api/auth/login', '/api/auth/2fa/verify', '/api/auth/totp/verify', '/api/auth/google/exchange', '/api/auth/password-reset/verify', '/api/auth/password-reset/reset'],
  limite(15, 50, { skipSuccessfulRequests: true }));
app.use(['/api/auth/register', '/api/auth/password-reset/request', '/api/auth/2fa/generate'], limite(15, 30));

// ==========================================
// AUTENTICACIÓN
// ==========================================
// Todo pide token salvo lo que está en esta lista. Cada servicio lo vuelve a comprobar.
const RUTAS_PUBLICAS = [
  ['GET', /^\/health$/],
  ['POST', /^\/api\/auth\/(login|register|refresh-token|logout)$/],
  ['POST', /^\/api\/auth\/2fa\/(generate|verify)$/],
  ['POST', /^\/api\/auth\/totp\/verify$/],
  ['POST', /^\/api\/auth\/password-reset\/(request|verify|reset)$/],
  ['GET', /^\/api\/auth\/google(\/callback)?$/],
  ['POST', /^\/api\/auth\/google\/exchange$/],
  ['GET', /^\/api\/menu\/(?!admin(\/|$))/],
  ['POST', /^\/api\/payments\/webhook$/]
];

app.use((req, res, next) => {
  // Estas cabeceras no se usan: se borran para que nadie pueda inventarse una identidad.
  delete req.headers['x-user-id'];
  delete req.headers['x-user-role'];

  const ruta = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
  if (RUTAS_PUBLICAS.some(([metodo, patron]) => metodo === req.method && patron.test(ruta))) {
    return next();
  }

  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'No se proporcionó token de autenticación' });
  }
  try {
    jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch (error) {
    res.status(401).json({ error: 'Token inválido o expirado' });
  }
});

// Health check del gateway
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'API Gateway',
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// PROXY
// ==========================================
const proxyRequest = async (req, res, serviceUrl) => {
  try {
    const response = await axios({
      method: req.method,
      url: `${serviceUrl}${req.baseUrl}${req.path}`,
      data: req.body,
      params: req.query,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': req.ip,
        ...(req.headers['user-agent'] && { 'User-Agent': req.headers['user-agent'] }),
        ...(req.headers.authorization && { Authorization: req.headers.authorization }),
        ...(req.headers['x-webhook-secret'] && { 'x-webhook-secret': req.headers['x-webhook-secret'] })
      }
    });
    res.status(response.status).json(response.data);
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    console.error('Servicio no disponible:', serviceUrl, error.code || error.message);
    res.status(503).json({ error: 'Servicio no disponible' });
  }
};

// El comprobante de una transferencia es un archivo, no JSON: pasa tal cual en los dos sentidos.
const reenviarArchivo = async (req, res) => {
  try {
    const response = await axios({
      method: req.method,
      url: `${SERVICES.orders}/api/orders/${encodeURIComponent(req.params.id)}/receipt`,
      data: Buffer.isBuffer(req.body) ? req.body : undefined,
      responseType: 'arraybuffer',
      timeout: 30000,
      validateStatus: () => true,
      headers: {
        Authorization: req.headers.authorization,
        ...(req.method === 'PUT' && { 'Content-Type': req.headers['content-type'] || 'application/octet-stream' })
      }
    });
    ['content-type', 'content-disposition', 'content-security-policy', 'cache-control'].forEach((nombre) => {
      if (response.headers[nombre]) res.setHeader(nombre, response.headers[nombre]);
    });
    res.status(response.status).send(Buffer.from(response.data));
  } catch (error) {
    console.error('Servicio no disponible:', SERVICES.orders, error.code || error.message);
    res.status(503).json({ error: 'Servicio no disponible' });
  }
};

const reenviar = (prefijo, servicio) => {
  const router = express.Router();
  router.all('*', (req, res) => proxyRequest(req, res, servicio));
  app.use(prefijo, router);
};

// ==========================================
// GOOGLE OAUTH
// ==========================================
// El navegador solo habla con el gateway: se copian la redirección y las cookies del
// ms1-autenticacion, que son las que atan el inicio de sesión a este navegador.
const redireccionGoogle = async (req, res) => {
  try {
    const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    const response = await axios.get(`${SERVICES.auth}${req.path}${query}`, {
      maxRedirects: 0,
      timeout: 30000,
      validateStatus: (status) => status === 302,
      headers: {
        'X-Forwarded-For': req.ip,
        ...(req.headers['user-agent'] && { 'User-Agent': req.headers['user-agent'] }),
        ...(req.headers.cookie && { Cookie: req.headers.cookie })
      }
    });
    if (response.headers['set-cookie']) res.setHeader('Set-Cookie', response.headers['set-cookie']);
    res.redirect(response.headers.location);
  } catch (error) {
    console.error('Error en el inicio con Google:', error.code || error.message);
    res.redirect(`${FRONTEND_URL}/login?error=google_callback_error`);
  }
};
app.get('/api/auth/google', redireccionGoogle);
app.get('/api/auth/google/callback', redireccionGoogle);

// ==========================================
// RUTAS
// ==========================================
// Auth Service
reenviar('/api/auth/2fa', SERVICES.auth);
reenviar('/api/auth/totp', SERVICES.auth);
reenviar('/api/auth/password-reset', SERVICES.auth);
['/register', '/login', '/refresh-token', '/logout', '/logout-all', '/google/exchange'].forEach((ruta) => {
  app.post(`/api/auth${ruta}`, (req, res) => proxyRequest(req, res, SERVICES.auth));
});
app.get('/api/auth/profile', (req, res) => proxyRequest(req, res, SERVICES.auth));
app.patch('/api/auth/profile', (req, res) => proxyRequest(req, res, SERVICES.auth));
reenviar('/api/users', SERVICES.auth);

// Menu Service
reenviar('/api/menu', SERVICES.menu);
reenviar('/api/favorites', SERVICES.menu);

// Order Service
app.route('/api/orders/:id/receipt')
  .put(express.raw({ type: () => true, limit: '5mb' }), reenviarArchivo)
  .get(reenviarArchivo);
['/api/admin', '/api/reports', '/api/delivery', '/api/notifications', '/api/addresses',
  '/api/coupons', '/api/orders'
].forEach((prefijo) => reenviar(prefijo, SERVICES.orders));

// Payment Service
reenviar('/api/payments', SERVICES.payments);
reenviar('/api/cards', SERVICES.payments);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  const estado = err.status || 500;
  if (estado === 413) return res.status(413).json({ error: 'El archivo es demasiado grande. El máximo es 5 MB' });
  res.status(estado).json({ error: estado < 500 ? 'Petición inválida' : 'Error interno del servidor' });
});

app.listen(PORT, HOST, () => {
  console.log(`API Gateway corriendo en http://localhost:${PORT} (escucha en ${HOST})`);
});
