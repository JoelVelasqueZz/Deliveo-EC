const axios = require('axios');
const { SERVICES, FRONTEND_URL } = require('../configuracion/direcciones');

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

module.exports = { redireccionGoogle };
