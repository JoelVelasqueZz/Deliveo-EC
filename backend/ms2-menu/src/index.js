require('./configuracion/entorno');
const express = require('express');

const menuRoutes = require('./rutas/menu');
const panelRoutes = require('./rutas/panel-restaurante');
const favoriteRoutes = require('./rutas/favoritos');
const internoRoutes = require('./rutas/interno');
const pool = require('./configuracion/base-de-datos');

const app = express();
const PORT = process.env.PORT || 3002;
// Servicio interno: solo se llega a través del gateway, nunca desde la red.
const HOST = process.env.HOST || '127.0.0.1';

// ============================================
// MIDDLEWARES
// ============================================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path.replace(/[0-9a-f]{32,}/gi, '[oculto]')}`);
  next();
});

// ============================================
// HEALTH CHECK
// ============================================
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ 
      status: 'OK', 
      service: 'Menu Service',
      database: 'Connected',
      timestamp: new Date().toISOString() 
    });
  } catch (error) {
    res.status(503).json({ 
      status: 'ERROR', 
      service: 'Menu Service',
      database: 'Disconnected'
    });
  }
});

// ============================================
// RUTAS
// ============================================
app.use('/api/menu/mine', panelRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/interno', internoRoutes);

// ============================================
// MANEJO DE ERRORES
// ============================================
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  const estado = err.status || 500;
  res.status(estado).json({ error: estado < 500 ? 'Petición inválida' : 'Error interno del servidor' });
});

// ============================================
// INICIAR SERVIDOR
// ============================================
app.listen(PORT, HOST, () => {
  console.log(`Menu Service corriendo en http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV}`);
});

process.on('SIGTERM', async () => {
  console.log('SIGTERM recibido, cerrando servidor...');
  await pool.end();
  process.exit(0);
});