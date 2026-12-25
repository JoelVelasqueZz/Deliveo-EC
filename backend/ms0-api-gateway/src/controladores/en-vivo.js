// La conexión en vivo no termina nunca: se reenvía según llega, sin esperar a tenerla completa.
const http = require('http');
const { SERVICES } = require('../configuracion/direcciones');

const reenviarEnVivo = (req, res) => {
  const ultimo = req.headers['last-event-id'];
  const interna = http.get(`${SERVICES.orders}/api/live`, {
    headers: { Authorization: req.headers.authorization, ...(ultimo && { 'Last-Event-ID': ultimo }) }
  }, (respuesta) => {
    res.status(respuesta.statusCode).set({ 'Content-Type': respuesta.headers['content-type'], 'Cache-Control': 'no-store' });
    res.flushHeaders();
    respuesta.on('data', (trozo) => res.write(trozo));
    respuesta.on('close', () => res.end());
  });
  interna.on('error', (error) => {
    if (res.destroyed) return; // quien miraba cerró la pantalla: no falló nada
    if (res.headersSent) return res.end();
    console.error('Servicio no disponible:', SERVICES.orders, error.code || error.message);
    res.status(503).json({ error: 'Servicio no disponible' });
  });
  res.on('close', () => interna.destroy());
};

module.exports = { reenviarEnVivo };
