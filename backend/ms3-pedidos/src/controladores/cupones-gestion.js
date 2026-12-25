// Los cupones que ofrece un restaurante, desde su panel, y todos los de la plataforma, desde el del administrador.
// req.alcance es el restaurante, o null si es un administrador sin elegir ninguno.
const cupones = require('../servicios/cupones');
const { comoEstan } = require('../servicios/restaurantes');
const { ruta, rechazar, esUuid } = require('../servicios/interno');

const getCoupons = ruta(async (req) => ({ coupons: await cupones.listar(req.alcance) }));

/** Un restaurante solo crea los suyos. El administrador elige de quién es, o lo deja de la plataforma. */
const createCoupon = ruta(async (req) => {
  let restaurantId = req.alcance;
  if (req.user.role === 'admin') {
    restaurantId = req.body.restaurant_id ?? null;
    if (restaurantId !== null && (!esUuid(restaurantId) || !(await comoEstan([restaurantId])).has(restaurantId))) throw rechazar(400, 'Ese restaurante no existe');
  }
  const coupon = await cupones.crear(req.body, restaurantId);
  req.res.status(201);
  return { message: `Cupón ${coupon.code} creado`, coupon };
});

const updateCoupon = ruta(async (req) => {
  if (!esUuid(req.params.id)) throw rechazar(404, 'Cupón no encontrado');
  return { message: 'Cupón actualizado', coupon: await cupones.cambiar(req.params.id, req.body, req.alcance) };
});

module.exports = { getCoupons, createCoupon, updateCoupon };
