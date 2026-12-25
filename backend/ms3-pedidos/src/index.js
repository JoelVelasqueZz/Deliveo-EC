require('./configuracion/entorno');
const express = require('express');

const orderRoutes = require('./rutas/pedidos');
const adminRoutes = require('./rutas/administracion');
const reportRoutes = require('./rutas/reportes');
const deliveryRoutes = require('./rutas/entregas');
const notificationRoutes = require('./rutas/notificaciones');
const addressRoutes = require('./rutas/direcciones');
const couponRoutes = require('./rutas/cupones');
const restaurantRoutes = require('./rutas/panel-restaurante');
const liveRoutes = require('./rutas/en-vivo');
const reviewRoutes = require('./rutas/resenas');
const internoRoutes = require('./rutas/interno');
const pool = require('./configuracion/base-de-datos');
const { iniciarTareas } = require('./servicios/tareas-pedidos');
const { escucharEventos } = require('./controladores/en-vivo');
const { iniciarEventos } = require('./servicios/eventos');

const app = express();
const PORT = process.env.PORT || 3003;
// Servicio interno: solo se llega a través del gateway, nunca desde la red.
const HOST = process.env.HOST || '127.0.0.1';

app.use(express.json());

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path.replace(/[0-9a-f]{32,}/gi, '[oculto]')}`);
  next();
});

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ 
      status: 'OK', 
      service: 'Order Service',
      database: 'Connected',
      timestamp: new Date().toISOString() 
    });
  } catch (error) {
    res.status(503).json({ 
      status: 'ERROR', 
      service: 'Order Service',
      database: 'Disconnected'
    });
  }
});

app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/restaurant', restaurantRoutes);
app.use('/api/live', liveRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/interno', internoRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  const estado = err.status || 500;
  if (estado === 413) return res.status(413).json({ error: 'El archivo es demasiado grande. El máximo es 5 MB' });
  res.status(estado).json({ error: estado < 500 ? 'Petición inválida' : 'Error interno del servidor' });
});

app.listen(PORT, HOST, () => {
  console.log(`Order Service corriendo en http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV}`);

  iniciarTareas();
  escucharEventos();
  iniciarEventos('payments');
});