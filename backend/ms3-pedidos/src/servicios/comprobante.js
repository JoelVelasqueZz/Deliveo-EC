// Lo que dice el comprobante de un pedido. El correo y el PDF salen de aquí, con lo que se guardó al hacer
// el pedido: no se vuelve a calcular nada, así que siempre coincide con lo que se cobró.
const pool = require('../configuracion/base-de-datos');
const { restauranteDe } = require('./restaurantes');

const METODOS = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia bancaria' };
const ENTREGA = { hand: 'Entrega en la mano', door: 'Dejar en la puerta', outside: 'Salir a recibirlo' };
const SIN_VALIDEZ = 'Este comprobante resume tu pedido. No es una factura y no tiene validez tributaria.';

const numeroDe = (id) => id.slice(0, 8).toUpperCase();
const dolares = (valor) => `${Number(valor) < 0 ? '-' : ''}$${Math.abs(Number(valor)).toFixed(2)}`;
const fecha = (cuando) => new Date(cuando).toLocaleString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

const platosDe = async (orderId) => {
  const { rows } = await pool.query(
    `SELECT oi.product_name, oi.quantity, oi.unit_price, oi.subtotal,
            (SELECT COALESCE(json_agg(json_build_object('name', x.name, 'price', x.price) ORDER BY x.name), '[]') FROM order_item_extras x WHERE x.order_item_id = oi.id) AS extras
     FROM order_items oi WHERE oi.order_id = $1 ORDER BY oi.product_name, oi.id`, [orderId]);
  return rows.map((i) => ({
    nombre: `${i.quantity} x ${i.product_name}`,
    detalle: [
      ...(i.quantity > 1 ? [`${dolares(i.unit_price)} cada uno`] : i.extras.length > 0 ? [`Precio ${dolares(i.unit_price)}`] : []),
      ...i.extras.map((x) => `+ ${x.name} ${dolares(x.price)}`)
    ],
    valor: dolares(i.subtotal)
  }));
};

const importesDe = async (order) => {
  const { rows: [cupon] } = order.coupon_id ? await pool.query('SELECT code, type FROM coupons WHERE id = $1', [order.coupon_id]) : { rows: [] };
  const con = cupon ? ` (${cupon.code})` : '';
  return [
    { nombre: 'Subtotal', valor: dolares(order.subtotal) },
    ...(Number(order.discount_amount) > 0 ? [{ nombre: `Descuento${con}`, valor: dolares(-order.discount_amount) }] : []),
    { nombre: order.tax_rate === null ? 'IVA' : `IVA (${Number((order.tax_rate * 100).toFixed(2))} %)`, valor: dolares(order.tax) },
    ...(order.fulfillment === 'pickup' ? [] : [{ nombre: `Envío${cupon?.type === 'free_shipping' ? ` gratis${con}` : ''}`, valor: dolares(order.delivery_fee) }]),
    ...(Number(order.tip_amount) > 0 ? [{ nombre: 'Propina para el repartidor', valor: dolares(order.tip_amount) }] : []),
    { nombre: 'Total', valor: dolares(order.total), total: true }
  ];
};

/** @param cliente { name } de ms1, o undefined si la cuenta ya no existe */
const comprobanteDe = async (order, cliente) => {
  const retiro = order.fulfillment === 'pickup';
  const [platos, importes, local] = await Promise.all([
    platosDe(order.id), importesDe(order),
    restauranteDe({ restaurant_id: order.restaurant_id }).catch(() => null) // si el menú no responde, sale sin la dirección del local
  ]);
  const delLocal = local && [local.address, local.city].filter(Boolean).join(', ');
  return {
    numero: numeroDe(order.id),
    restaurante: order.restaurant_name ?? local?.name ?? 'Restaurante',
    platos,
    importes,
    total: dolares(order.total),
    datos: [
      { titulo: 'Restaurante', lineas: [order.restaurant_name ?? local?.name, delLocal].filter(Boolean) },
      { titulo: 'Cliente', lineas: [cliente?.name ?? 'Cuenta eliminada'] },
      { titulo: 'Fecha', lineas: [`Pedido: ${fecha(order.created_at)}`, ...(order.delivered_at ? [`${retiro ? 'Retirado' : 'Entregado'}: ${fecha(order.delivered_at)}`] : [])] },
      retiro
        ? { titulo: 'Retiro en el local', lineas: [delLocal || order.restaurant_name] }
        : { titulo: 'Dirección de entrega', lineas: [[order.street, order.city, order.postal_code].filter(Boolean).join(', '), order.reference, order.delivery_option && ENTREGA[order.delivery_option]].filter(Boolean) },
      { titulo: 'Pago', lineas: [
        `${METODOS[order.payment_method] ?? 'Pago en línea'}, pagado`,
        ...(Number(order.tip_after_amount) > 0 ? [`Además dejaste ${dolares(order.tip_after_amount)} de propina después de la entrega, con tarjeta`] : [])
      ] }
    ],
    aviso: SIN_VALIDEZ
  };
};

module.exports = { comprobanteDe, platosDe, numeroDe, dolares, SIN_VALIDEZ };
