// Los pedidos que atiende un restaurante. req.alcance es el suyo, y todas las consultas filtran por él:
// un pedido de otro responde igual que uno que no existe.
const pool = require('../configuracion/base-de-datos');
const { cambiarEstado, CambioInvalido, responderError } = require('../servicios/estados');
const { aceptar } = require('../servicios/atencion');
const { comprobarPin } = require('../servicios/pin');
const { paraRestaurante, nombreCorto } = require('../servicios/vistas');
const { conPersonas } = require('../servicios/usuarios');
const { responderFallo, esUuid } = require('../servicios/interno');

// Uno sin pagar no es asunto suyo todavía; uno cancelado, solo si llegó a recibirlo
const VISIBLE = `status <> 'pending' AND (fulfillment IS NULL OR status = 'scheduled' OR placed_at IS NOT NULL)`;
const GRUPOS = {
  active: "status IN ('scheduled', 'placed', 'confirmed', 'preparing', 'ready', 'delivering')",
  history: "status IN ('delivered', 'cancelled')"
};
const ITEMS = `(SELECT json_agg(json_build_object('product_id', oi.product_id, 'name', oi.product_name, 'quantity', oi.quantity, 'subtotal', oi.subtotal,
    'extras', (SELECT COALESCE(json_agg(x.name ORDER BY x.name), '[]') FROM order_item_extras x WHERE x.order_item_id = oi.id)) ORDER BY oi.product_name)
  FROM order_items oi WHERE oi.order_id = orders.id) AS items`;

const conNombres = async (rows) => (await conPersonas(rows, { user_id: { cliente: 'name' }, delivery_person_id: { repartidor: 'name' } }))
  .map((o) => ({ ...paraRestaurante(o), customer_name: nombreCorto(o.cliente), courier_name: o.delivery_person_id ? nombreCorto(o.repartidor) : null, items: o.items ?? [] }));

const getOrders = async (req, res) => {
  try {
    const { group = 'active' } = req.query;
    const pagina = Math.max(1, parseInt(req.query.page) || 1);
    const POR_PAGINA = 20;
    if (!Object.hasOwn(GRUPOS, group)) return res.status(400).json({ error: 'Lista inválida' });
    const donde = `restaurant_id = $1 AND ${VISIBLE} AND ${GRUPOS[group]}`;
    // Los activos se ven todos; el historial, por páginas
    const { rows } = await pool.query(
      `SELECT *, ${ITEMS} FROM orders WHERE ${donde}
       ORDER BY ${group === 'active' ? 'COALESCE(placed_at, created_at)' : 'COALESCE(delivered_at, updated_at) DESC'}
       ${group === 'active' ? '' : `LIMIT ${POR_PAGINA} OFFSET ${(pagina - 1) * POR_PAGINA}`}`, [req.alcance]);
    const { rows: [{ total }] } = await pool.query(`SELECT COUNT(*)::int AS total FROM orders WHERE ${donde}`, [req.alcance]);
    res.json({ orders: await conNombres(rows), total, pages: group === 'active' ? 1 : Math.ceil(total / POR_PAGINA) });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener los pedidos');
  }
};

const getOrder = async (req, res) => {
  try {
    const { rows } = esUuid(req.params.id)
      ? await pool.query(`SELECT *, ${ITEMS} FROM orders WHERE id = $1 AND restaurant_id = $2 AND ${VISIBLE}`, [req.params.id, req.alcance]) : { rows: [] };
    if (rows.length === 0) return res.status(404).json({ error: 'Pedido no encontrado' });
    res.json({ order: (await conNombres(rows))[0] });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener el pedido');
  }
};

/** Ejecuta una acción sobre un pedido suyo y responde con cómo quedó. */
const accion = (mensaje, hacer) => async (req, res) => {
  const { id } = req.params;
  const quien = {
    rol: 'restaurant',
    por: req.user.userId,
    revisar: (o) => { if (o.restaurant_id !== req.alcance || o.status === 'pending') throw new CambioInvalido(404, 'Pedido no encontrado'); }
  };
  try {
    if (!esUuid(id)) throw new CambioInvalido(404, 'Pedido no encontrado');
    res.json({ message: mensaje, order: paraRestaurante(await hacer(id, req, quien)) });
  } catch (error) {
    responderError(res, error, 'Error al actualizar el pedido');
  }
};

const acceptOrder = accion('Pedido aceptado', (id, req, quien) => aceptar(id, { ...quien, minutos: req.body.prep_minutes, restaurantId: req.alcance }));

const rejectOrder = accion('Pedido rechazado', (id, req, quien) => {
  const { reason } = req.body;
  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 200) {
    throw new CambioInvalido(400, 'Escribe el motivo del rechazo: el cliente lo verá');
  }
  return cambiarEstado(id, 'cancelled', { ...quien, motivo: reason.trim() });
});

const markReady = accion('Pedido listo', (id, req, quien) => cambiarEstado(id, 'ready', quien));

// Un retiro lo entrega el restaurante, con el PIN del cliente
const deliverPickup = accion('Pedido entregado', async (id, req, quien) => {
  await comprobarPin(id, req.body.pin, "restaurant_id = $2 AND fulfillment = 'pickup' AND status = 'ready'", [req.alcance]);
  return cambiarEstado(id, 'delivered', quien);
});

module.exports = { getOrders, getOrder, acceptOrder, rejectOrder, markReady, deliverPickup };
