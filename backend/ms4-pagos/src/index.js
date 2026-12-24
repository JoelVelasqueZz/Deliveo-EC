require('./configuracion/entorno');
const express = require('express');

const paymentRoutes = require('./rutas/pagos');
const cardRoutes = require('./rutas/tarjetas');
const internoRoutes = require('./rutas/interno');
const pool = require('./configuracion/base-de-datos');
const { iniciarEventos } = require('./servicios/eventos');
const { alResponderPedidos } = require('./servicios/cobros');

const app = express();
const PORT = process.env.PORT || 3004;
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
      service: 'Payment Service',
      database: 'Connected',
      timestamp: new Date().toISOString() 
    });
  } catch (error) {
    res.status(503).json({ 
      status: 'ERROR', 
      service: 'Payment Service',
      database: 'Disconnected'
    });
  }
});

app.use('/api/payments', paymentRoutes);
app.use('/api/cards', cardRoutes);
app.use('/interno', internoRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  const estado = err.status || 500;
  res.status(estado).json({ error: estado < 500 ? 'Petición inválida' : 'Error interno del servidor' });
});

app.listen(PORT, HOST, () => {
  console.log(`Payment Service corriendo en http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV}`);
  iniciarEventos('orders', alResponderPedidos);
});