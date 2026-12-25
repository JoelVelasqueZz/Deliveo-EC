// Cuánto costaría un pedido, con los precios y las reglas de este momento. La usan la vista previa
// y la creación del pedido: por eso lo que se ve antes de pagar es exactamente lo que se cobra.
const { pedir, esUuid } = require('./interno');
const { centavos, calcularCobro } = require('./precios');
const { calcularDescuento, CuponInvalido } = require('./reglas-cupon');
const { MINUTOS_DE_REPARTO } = require('./tiempos');

const MAX_POR_PRODUCTO = 50;
const MAX_PRODUCTOS = 50;
const MAX_PROPINA = 100;
// Con zona horaria: "2026-12-25T13:30:00.000Z". Sin ella, la hora dependería de quién la lea
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

class PedidoInvalido extends Error {
  constructor(mensaje, datos = {}) { super(mensaje); this.datos = datos; }
}

/** Devuelve por qué lo pedido no es válido, o null. No mira precios ni horarios. */
const revisarLoPedido = ({ items, fulfillment = 'delivery', scheduled_for: programado, tip = 0, couponId }) => {
  if (!Array.isArray(items) || items.length === 0) return 'Debe incluir al menos un producto';
  if (items.length > MAX_PRODUCTOS) return `No se pueden pedir más de ${MAX_PRODUCTOS} productos distintos`;
  for (const item of items) {
    if (!item || !esUuid(item.product_id)) return 'Producto inválido';
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_POR_PRODUCTO) {
      return `La cantidad debe ser un número entero entre 1 y ${MAX_POR_PRODUCTO}`;
    }
    if (item.extras != null && !(Array.isArray(item.extras) && item.extras.every(esUuid))) return 'Extras inválidos';
  }
  if (!['delivery', 'pickup'].includes(fulfillment)) return 'Elige entrega a domicilio o retiro en el local';
  if (programado != null && !(typeof programado === 'string' && FECHA_ISO.test(programado) && !Number.isNaN(Date.parse(programado)))) {
    return 'La hora elegida no es válida';
  }
  if (typeof tip !== 'number' || !(tip >= 0 && tip <= MAX_PROPINA) || centavos(tip) !== tip) return `La propina debe estar entre $0 y $${MAX_PROPINA}`;
  if (fulfillment === 'pickup' && tip > 0) return 'En un retiro no hay propina para el repartidor';
  if (couponId != null && !esUuid(couponId)) return 'Cupón no válido';
  return null;
};

/**
 * Pregunta al menú por los productos y el restaurante. Lanza PedidoInvalido si algo no se puede pedir.
 * "motivo" dice por qué el restaurante no recibe este pedido, aunque los productos existan.
 */
const consultarMenu = async ({ items, scheduled_for: programado }) => {
  const { productos, extras, restaurantes } = await pedir('menu', '/productos/consulta', {
    metodo: 'POST',
    cuerpo: { productos: items.map((i) => i.product_id), extras: items.flatMap((i) => i.extras || []), cuando: programado ?? undefined }
  });
  const porId = new Map(productos.map((p) => [p.id, p]));
  const faltan = items.filter((i) => !porId.get(i.product_id.toLowerCase())?.disponible).map((i) => i.product_id);
  if (faltan.length > 0) throw new PedidoInvalido('Un producto de tu carrito ya no está disponible. Quítalo e inténtalo de nuevo', { unavailable: faltan });
  const pedidos = items.map((item) => {
    const producto = porId.get(item.product_id.toLowerCase());
    const deseados = new Set((item.extras || []).map((id) => id.toLowerCase()));
    const elegidos = extras.filter((e) => deseados.has(e.id) && e.product_id === producto.id && e.disponible);
    if (elegidos.length !== deseados.size) throw new PedidoInvalido('Alguno de los extras ya no está disponible', { unavailable: [item.product_id] });
    const unidad = elegidos.reduce((suma, e) => suma + parseFloat(e.price), parseFloat(producto.price));
    return { producto, cantidad: item.quantity, extras: elegidos, total: centavos(unidad * item.quantity) };
  });
  if (restaurantes.length !== 1) throw new PedidoInvalido('Todos los productos del pedido deben ser del mismo restaurante');
  const [restaurante] = restaurantes;
  const subtotal = centavos(pedidos.reduce((suma, p) => suma + p.total, 0));
  const motivo = restaurante.motivo
    ?? (subtotal < restaurante.min_order ? `El pedido mínimo de ${restaurante.name} es $${restaurante.min_order.toFixed(2)}` : null);
  return { pedidos, restaurante, subtotal, motivo };
};

/** Aplica el cupón y calcula el cobro. Dentro de la transacción del pedido, "bloquear" impide gastar el cupón dos veces. */
const calcular = async (db, { restaurante, subtotal }, { couponId, fulfillment, tip = 0 }, userId, { bloquear = false } = {}) => {
  const retiro = fulfillment === 'pickup';
  let cupon = null;
  let descuento;
  if (couponId) {
    ({ rows: [cupon] } = await db.query(`SELECT * FROM coupons WHERE id = $1${bloquear ? ' FOR UPDATE' : ''}`, [couponId]));
    descuento = await calcularDescuento(db, cupon, userId, subtotal, { restaurantId: restaurante.id, retiro });
  }
  return { cupon, cobro: calcularCobro({ subtotal, restaurante, retiro, cupon: descuento, propina: tip }) };
};

/** Lo que ve el cliente antes de pagar. Un cupón que no vale no impide ver el resto. */
const vistaPrevia = async (db, datos, userId) => {
  const menu = await consultarMenu(datos);
  let resultado;
  let errorDeCupon = null;
  try {
    resultado = await calcular(db, menu, datos, userId);
  } catch (error) {
    if (!(error instanceof CuponInvalido)) throw error;
    errorDeCupon = error.message;
    resultado = await calcular(db, menu, { ...datos, couponId: null }, userId);
  }
  const { restaurante: r, pedidos, motivo } = menu;
  const { cobro, cupon } = resultado;
  return {
    restaurant: { id: r.id, name: r.name, address: r.address, city: r.city, min_order: r.min_order, delivery_fee: r.delivery_fee },
    items: pedidos.map(({ producto, cantidad, extras, total }) => ({
      product_id: producto.id, name: producto.name, image_url: producto.image_url, price: Number(producto.price), quantity: cantidad,
      extras: extras.map((e) => ({ id: e.id, name: e.name, price: Number(e.price) })), subtotal: total
    })),
    subtotal: cobro.subtotal,
    discount: cobro.descuento,
    tax_rate: r.tax_rate,
    tax: cobro.iva,
    delivery_fee: cobro.envio,
    tip: cobro.propina,
    total: cobro.total,
    coupon: cupon && { id: cupon.id, code: cupon.code, free_shipping: cupon.type === 'free_shipping' },
    coupon_error: errorDeCupon,
    estimated_minutes: r.minutos + (datos.fulfillment === 'pickup' ? 0 : MINUTOS_DE_REPARTO),
    can_order: motivo === null,
    reason: motivo
  };
};

module.exports = { revisarLoPedido, consultarMenu, calcular, vistaPrevia, PedidoInvalido };
