require('./configuracion/entorno');
const express = require('express');

const authRoutes = require('./rutas/autenticacion');
const userRoutes = require('./rutas/usuarios');
const twoFactorRoutes = require('./rutas/dos-pasos');
const totpRoutes = require('./rutas/totp');
const passwordResetRoutes = require('./rutas/recuperar-contrasena');
const internoRoutes = require('./rutas/interno');
const pool = require('./configuracion/base-de-datos');
const passport = require('./configuracion/passport');

const app = express();
// La IP real del cliente la pone el gateway, que corre en este mismo equipo. En Docker, en su misma red.
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback');
const PORT = process.env.PORT || 3001;
// Servicio interno: solo se llega a través del gateway, nunca desde la red.
const HOST = process.env.HOST || '127.0.0.1';

// ============================================
// MIDDLEWARES
// ============================================
app.use(express.json());
app.use(passport.initialize());
app.use(express.urlencoded({ extended: true }));

// Logging de requests
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path.replace(/[0-9a-f]{32,}/gi, '[oculto]')}`);
  next();
});

// ============================================
// HEALTH CHECK
// ============================================
app.get('/health', async (req, res) => {
  try {
    // Verificar conexión a la base de datos
    await pool.query('SELECT 1');
    res.json({ 
      status: 'OK', 
      service: 'Auth Service',
      database: 'Connected',
      timestamp: new Date().toISOString() 
    });
  } catch (error) {
    res.status(503).json({ 
      status: 'ERROR', 
      service: 'Auth Service',
      database: 'Disconnected'
    });
  }
});

// ============================================
// RUTAS
// ============================================
app.use('/api/auth', authRoutes);
app.use('/api/auth/2fa', twoFactorRoutes);
app.use('/api/auth/totp', totpRoutes);
app.use('/api/auth/password-reset', passwordResetRoutes);
app.use('/api/users', userRoutes);
app.use('/interno', internoRoutes);

// ============================================
// MANEJO DE ERRORES
// ============================================

// Ruta no encontrada
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Error handler global
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  const estado = err.status || 500;
  res.status(estado).json({ error: estado < 500 ? 'Petición inválida' : 'Error interno del servidor' });
});

// ============================================
// INICIAR SERVIDOR (solo después de conectar a BD)
// ============================================
const startServer = async () => {
  try {
    // 1. PRIMERO: Verificar conexión a PostgreSQL
    console.log('🔄 Verificando conexión a PostgreSQL...');
    await pool.query('SELECT NOW()');
    console.log('✅ CONECTADO A POSTGRESQL EXITOSAMENTE');

    // 2. LUEGO: Iniciar servidor
    app.listen(PORT, HOST, () => {
      console.log('');
      console.log('════════════════════════════════════════');
      console.log('🚀 AUTH SERVICE INICIADO CORRECTAMENTE');
      console.log('════════════════════════════════════════');
      console.log(`📍 URL: http://localhost:${PORT}`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log('════════════════════════════════════════');
      console.log('');
    });
  } catch (error) {
    console.error('❌ ERROR AL INICIAR SERVIDOR:', error);
    console.error('❌ No se pudo conectar a PostgreSQL');
    process.exit(1);
  }
};

// Iniciar servidor
startServer();

// Manejo de shutdown graceful
process.on('SIGTERM', async () => {
  console.log('SIGTERM recibido, cerrando servidor...');
  await pool.end();
  process.exit(0);
});