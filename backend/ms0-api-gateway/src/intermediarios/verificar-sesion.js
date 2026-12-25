const jwt = require('jsonwebtoken');

// Todo pide token salvo lo que está en esta lista. Cada servicio lo vuelve a comprobar.
const RUTAS_PUBLICAS = [
  ['GET', /^\/health$/],
  ['POST', /^\/api\/auth\/(login|register|refresh-token|logout)$/],
  ['POST', /^\/api\/auth\/2fa\/(generate|verify)$/],
  ['POST', /^\/api\/auth\/totp\/verify$/],
  ['POST', /^\/api\/auth\/password-reset\/(request|verify|reset)$/],
  ['GET', /^\/api\/auth\/google(\/callback)?$/],
  ['POST', /^\/api\/auth\/google\/exchange$/],
  ['GET', /^\/api\/menu\/(?!(admin|mine)(\/|$))/],
  ['GET', /^\/api\/reviews$/],
  ['POST', /^\/api\/payments\/webhook$/]
];

const verificarSesion = (req, res, next) => {
  // Estas cabeceras no se usan: se borran para que nadie pueda inventarse una identidad.
  delete req.headers['x-user-id'];
  delete req.headers['x-user-role'];

  const ruta = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
  if (RUTAS_PUBLICAS.some(([metodo, patron]) => metodo === req.method && patron.test(ruta))) {
    return next();
  }

  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'No se proporcionó token de autenticación' });
  }
  try {
    jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch (error) {
    res.status(401).json({ error: 'Token inválido o expirado' });
  }
};

module.exports = verificarSesion;
