require('./configuracion/entorno');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { FRONTEND_URL } = require('./configuracion/direcciones');
const limites = require('./intermediarios/limites');
const verificarSesion = require('./intermediarios/verificar-sesion');
const rutasAutenticacion = require('./rutas/autenticacion');
const rutasMenu = require('./rutas/menu');
const rutasPedidos = require('./rutas/pedidos');
const rutasPagos = require('./rutas/pagos');

const app = express();
const PORT = process.env.PORT || 3000;
// Solo este equipo. Para abrir el gateway a la red hay que pedirlo con HOST en el .env.
const HOST = process.env.HOST || '127.0.0.1';

// Solo en Docker: ahí delante está nginx y es él quien sabe la IP del cliente. Sin esto no se cree a nadie.
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY);

app.use(helmet());

// CORS
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Last-Event-ID']
}));

// PostgreSQL no admite el carácter nulo en un texto. Ninguna petición de la app lo lleva
const sinNulos = (clave, valor) => { if (typeof valor === 'string' && valor.includes('\0')) throw new SyntaxError('carácter nulo'); return valor; };
app.use((req, res, next) => (req.originalUrl.includes('%00') ? res.status(400).json({ error: 'Petición inválida' }) : next()));
app.use(express.json({ reviver: sinNulos }));

// Registro de peticiones: nunca el cuerpo ni la query, que llevan contraseñas y códigos.
const ocultarTokens = (ruta) => ruta.replace(/[0-9a-f]{32,}/gi, '[oculto]');
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${ocultarTokens(req.path)}`);
  next();
});

app.use(limites);
app.use(verificarSesion);

// Health check del gateway
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'API Gateway',
    timestamp: new Date().toISOString()
  });
});

app.use(rutasAutenticacion);
app.use(rutasMenu);
app.use(rutasPedidos);
app.use(rutasPagos);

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
