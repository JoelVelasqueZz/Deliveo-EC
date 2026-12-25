// Reglas de los cupones. Las usan la vista previa del carrito y la creación del pedido,
// así el descuento que se cobra es siempre el que calcula el servidor.
const { centavos } = require('./precios');

class CuponInvalido extends Error {}

const DIAS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

/**
 * Comprueba que el usuario puede usar el cupón y devuelve { descuento, envioGratis, pagadoPor }.
 * @param db pool, o el client de la transacción que tiene bloqueada la fila del cupón
 * @param restaurantId de quién es el pedido
 */
const calcularDescuento = async (db, coupon, userId, subtotal, { restaurantId, retiro = false }) => {
  // El de otra persona responde igual que uno que no existe
  if (!coupon || !coupon.active || (coupon.user_id && coupon.user_id !== userId)) throw new CuponInvalido('Cupón no válido');
  if (coupon.restaurant_id && coupon.restaurant_id !== restaurantId) throw new CuponInvalido('Este cupón es de otro restaurante');
  if (coupon.type === 'free_shipping' && retiro) throw new CuponInvalido('Este cupón es de envío gratis y no sirve para un retiro en el local');

  const now = new Date();
  if (coupon.valid_from && new Date(coupon.valid_from) > now) throw new CuponInvalido('Cupón aún no es válido');
  if (coupon.valid_until && new Date(coupon.valid_until) < now) throw new CuponInvalido('Cupón expirado');

  const today = now.getDay();
  if (coupon.day_of_week !== null && coupon.day_of_week !== today) {
    throw new CuponInvalido(`Este cupón solo es válido los ${DIAS[coupon.day_of_week]}`);
  }
  if (coupon.is_weekend_only && today !== 0 && today !== 6) {
    throw new CuponInvalido('Este cupón solo es válido los fines de semana');
  }
  if (coupon.min_amount && subtotal < parseFloat(coupon.min_amount)) {
    throw new CuponInvalido(`Monto mínimo de compra: $${coupon.min_amount}`);
  }
  if (coupon.max_uses_total !== null && coupon.current_uses >= coupon.max_uses_total) {
    throw new CuponInvalido('Este cupón ya se agotó');
  }

  const usos = await db.query(
    'SELECT COUNT(*) as count FROM coupon_usage WHERE coupon_id = $1 AND user_id = $2',
    [coupon.id, userId]
  );
  if (parseInt(usos.rows[0].count) >= coupon.max_uses_per_user) {
    throw new CuponInvalido('Ya has usado este cupón el máximo de veces permitido');
  }

  if (coupon.trigger_type === 'first_purchase') {
    // Bloquear el cupón no basta: con dos distintos a la vez, los dos pedidos serían el primero
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`primera-compra:${userId}`]);
    const pedidos = await db.query(
      'SELECT COUNT(*) as count FROM orders WHERE user_id = $1 AND status != $2',
      [userId, 'cancelled']
    );
    if (parseInt(pedidos.rows[0].count) > 0) throw new CuponInvalido('Este cupón es solo para la primera compra');
  }

  let descuento = 0;
  if (coupon.type === 'percentage') {
    descuento = (subtotal * parseFloat(coupon.value)) / 100;
    if (coupon.max_discount) descuento = Math.min(descuento, parseFloat(coupon.max_discount));
  } else if (coupon.type === 'fixed') {
    descuento = parseFloat(coupon.value);
  }
  return {
    descuento: centavos(Math.min(Math.max(descuento, 0), subtotal)),
    envioGratis: coupon.type === 'free_shipping',
    pagadoPor: coupon.restaurant_id ? 'restaurant' : 'platform'
  };
};

module.exports = { calcularDescuento, CuponInvalido };
