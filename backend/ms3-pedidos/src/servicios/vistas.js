// Qué campos de un pedido recibe cada quien. Son listas cerradas: una columna nueva no se envía a nadie
// hasta que se añade aquí. El PIN solo está en la del cliente.
const elegir = (campos) => (order) => Object.fromEntries(campos.map((c) => [c, order[c]]));

const COMUNES = [
  'id', 'status', 'restaurant_id', 'restaurant_name', 'fulfillment', 'scheduled_for', 'special_instructions', 'prep_minutes', 'estimated_ready_at',
  'created_at', 'placed_at', 'confirmed_at', 'preparing_at', 'ready_at', 'picked_up_at', 'delivered_at', 'cancelled_by', 'cancel_reason'
];
const DEL_CLIENTE = [
  ...COMUNES, 'subtotal', 'discount_amount', 'delivery_fee', 'tax', 'tax_rate', 'tip_amount', 'tip_after_amount', 'total', 'coupon_id',
  'payment_method', 'payment_status', 'payment_confirmed_at', 'street', 'city', 'postal_code', 'reference',
  'delivery_option', 'delivery_instructions', 'estimated_delivery', 'updated_at'
];
const DEL_ADMIN = [
  ...DEL_CLIENTE, 'user_id', 'delivery_person_id', 'accepted_at', 'commission_rate', 'commission_amount', 'courier_fee', 'restaurant_payout', 'platform_net',
  'coupon_funded_by', 'settlement_id', 'cash_receipt_id'
];
const DEL_RESTAURANTE = [...COMUNES, 'subtotal', 'tax', 'commission_rate', 'commission_amount', 'restaurant_payout', 'payment_method'];
const DEL_REPARTIDOR = [
  'id', 'status', 'restaurant_id', 'restaurant_name', 'created_at', 'ready_at', 'accepted_at', 'picked_up_at', 'delivered_at', 'scheduled_for',
  'street', 'city', 'postal_code', 'reference', 'delivery_option', 'payment_method', 'total', 'courier_fee', 'tip_amount', 'tip_after_amount'
];

const PIN_INTENTOS = 5;
const bloqueado = (o) => o.pin_attempts >= PIN_INTENTOS;
const terminado = (o) => ['delivered', 'cancelled'].includes(o.status);

const paraCliente = (o) => ({ ...elegir(DEL_CLIENTE)(o), delivery_pin: terminado(o) ? null : o.delivery_pin, pin_blocked: bloqueado(o) });
const paraAdmin = (o) => ({ ...elegir(DEL_ADMIN)(o), needs_pin: o.delivery_pin !== null, pin_blocked: bloqueado(o) });
/** Lo que el restaurante cobra en mano: solo en un retiro que se paga en efectivo. */
const paraRestaurante = (o) => ({
  ...elegir(DEL_RESTAURANTE)(o),
  discount_amount: o.coupon_funded_by === 'restaurant' ? o.discount_amount : '0.00', // el de la plataforma no le afecta
  collect_amount: o.fulfillment === 'pickup' && o.payment_method === 'cash' ? o.total : null,
  pin_blocked: bloqueado(o)
});
/** Las instrucciones de entrega son del que ya aceptó el pedido. */
const paraRepartidor = (o) => ({
  ...elegir(DEL_REPARTIDOR)(o),
  earnings: o.fulfillment === null ? null : (Number(o.courier_fee) + Number(o.tip_amount) + Number(o.tip_after_amount)).toFixed(2),
  collect_amount: o.payment_method === 'cash' ? o.total : null,
  needs_pin: o.delivery_pin !== null,
  pin_blocked: bloqueado(o),
  ...(o.delivery_person_id && { delivery_instructions: o.delivery_instructions, special_instructions: o.special_instructions })
});

/** "Carla Cliente Pérez" -> "Carla C." */
const nombreCorto = (nombre) => {
  const [pila, apellido] = (nombre || '').trim().split(/\s+/);
  return pila ? `${pila}${apellido ? ` ${apellido[0].toUpperCase()}.` : ''}` : 'Cliente';
};

module.exports = { paraCliente, paraAdmin, paraRestaurante, paraRepartidor, nombreCorto, PIN_INTENTOS };
