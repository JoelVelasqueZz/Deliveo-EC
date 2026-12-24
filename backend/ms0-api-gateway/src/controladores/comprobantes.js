const axios = require('axios');
const { SERVICES } = require('../configuracion/direcciones');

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

module.exports = { reenviarArchivo };
