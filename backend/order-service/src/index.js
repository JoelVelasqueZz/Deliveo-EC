require('./config/entorno');
const express = require('express');

const orderRoutes = require('./routes/orderRoutes');
const adminRoutes = require('./routes/adminRoutes');
const reportRoutes = require('./routes/reportRoutes');
const deliveryRoutes = require('./routes/deliveryRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const addressRoutes = require('./routes/addressRoutes');
const favoriteRoutes = require('./routes/favoriteRoutes');
const cardRoutes = require('./routes/cardRoutes');
const couponRoutes = require('./routes/couponRoutes');
const pool = require('./config/database');
const { startSchedulers } = require('./schedulers/orderStatusScheduler');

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
app.use('/api/favorites', favoriteRoutes);
app.use('/api/cards', cardRoutes);
app.use('/api/coupons', couponRoutes);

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

  // Iniciar schedulers para cambios automáticos de estado
  startSchedulers();
});