// Sumas del reparto del dinero, iguales en los reportes, el panel de cada restaurante y sus liquidaciones.
// Cada pedido guarda sus montos: aquí no se vuelve a calcular ninguno. Los anteriores a la sesión 5 no tienen
// reparto y cuentan como cero en la comisión y en lo que recibe cada uno.
const suma = (que, nombre) => `COALESCE(SUM(${que}), 0)::numeric(12,2) AS ${nombre}`;

const SUYO = "coupon_funded_by = 'restaurant'"; // el cupón lo paga el restaurante
/** Lo de un restaurante: payout = sales - discounts + tax - commission - courier_cost, y amount = payout - cash_collected. */
const SUMAS_RESTAURANTE = [
  'COUNT(*)::int AS orders_count',
  suma('subtotal', 'sales'),
  suma(`CASE WHEN ${SUYO} THEN discount_amount ELSE 0 END`, 'discounts'),
  suma('tax', 'tax'),
  suma('commission_amount', 'commission'),
  suma(`CASE WHEN ${SUYO} THEN courier_fee - delivery_fee ELSE 0 END`, 'courier_cost'),
  suma('restaurant_payout', 'payout'),
  suma(`CASE WHEN fulfillment = 'pickup' AND payment_method = 'cash' THEN total ELSE 0 END`, 'cash_collected'),
  suma(`restaurant_payout - CASE WHEN fulfillment = 'pickup' AND payment_method = 'cash' THEN total ELSE 0 END`, 'amount')
].join(', ');

/** Lo de todas las partes: total + propinas posteriores = restaurant_payout + courier_earnings + platform_net. */
const SUMAS_PLATAFORMA = [
  'COUNT(*)::int AS orders',
  suma('subtotal', 'sales'), suma('discount_amount', 'discounts'), suma('tax', 'tax'), suma('delivery_fee', 'delivery_fees'),
  suma('total', 'total'), suma('commission_amount', 'commission'), suma('restaurant_payout', 'restaurant_payout'),
  suma('courier_fee + tip_amount + tip_after_amount', 'courier_earnings'), suma('platform_net', 'platform_net')
].join(', ');

module.exports = { SUMAS_RESTAURANTE, SUMAS_PLATAFORMA };
