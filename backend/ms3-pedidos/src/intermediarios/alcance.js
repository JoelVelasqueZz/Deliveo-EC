// De qué restaurante es lo que se puede ver y cambiar en esta petición (req.alcance).
// Los controladores filtran siempre por él: lo de otro restaurante responde "no encontrado".
const { esUuid } = require('../servicios/interno');

/** La cuenta de un restaurante solo alcanza el suyo. Sale de la cuenta, nunca de la petición. */
const suRestaurante = (req, res, next) => {
  if (req.user?.role !== 'restaurant' || !req.user.restaurantId) {
    return res.status(403).json({ error: 'Acceso denegado. Esta sección es de los restaurantes' });
  }
  req.alcance = req.user.restaurantId;
  next();
};

/** Un administrador alcanza todos (null), o el que elija con ?restaurant_id. Va después de verificar-rol. */
const elegido = (req, res, next) => {
  const { restaurant_id: id } = req.query;
  if (id !== undefined && !esUuid(id)) return res.status(400).json({ error: 'Restaurante inválido' });
  req.alcance = id ?? null;
  next();
};

module.exports = { suRestaurante, elegido };
