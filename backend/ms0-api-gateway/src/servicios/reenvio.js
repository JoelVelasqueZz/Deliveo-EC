// Pasa cada petición al servicio que la atiende y devuelve su respuesta.
const express = require('express');
const axios = require('axios');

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

/** Reenvía a un servicio todo lo que empieza por un prefijo. */
const reenviar = (rutas, prefijo, servicio) => {
  const router = express.Router();
  router.all('*', (req, res) => proxyRequest(req, res, servicio));
  rutas.use(prefijo, router);
};

module.exports = { proxyRequest, reenviar };
