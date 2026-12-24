const jwt = require('jsonwebtoken');
const { pedir, RespuestaInterna } = require('../servicios/interno');

// Cada servicio comprueba el token por su cuenta. No se confia en cabeceras como
// x-user-id: cualquiera que llegue al puerto podria inventarlas.
const authMiddleware = async (req, res, next) => {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'No se proporcionó token de autenticación' });
  }

  let datos;
  try {
    datos = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  try {
    // El rol y el estado se preguntan a ms1-autenticacion cada vez, sin guardarlos:
    // el token puede llevar un rol que ya se quitó o ser de una cuenta desactivada.
    const { usuario } = await pedir('auth', `/usuarios/${encodeURIComponent(datos.userId)}`);
    if (!usuario.is_active) return res.status(401).json({ error: 'Token inválido o expirado' });
    req.user = { userId: usuario.id, email: usuario.email, role: usuario.role, restaurantId: usuario.restaurant_id };
  } catch (error) {
    if (error instanceof RespuestaInterna && error.estado === 404) {
      return res.status(401).json({ error: 'Token inválido o expirado' });
    }
    console.error('Error al verificar autenticación:', error.message);
    return res.status(503).json({ error: 'No se pudo comprobar tu sesión. Inténtalo de nuevo en unos minutos' });
  }
  next();
};

module.exports = authMiddleware;
