const pool = require('../configuracion/base-de-datos');
const { CuponInvalido } = require('../servicios/reglas-cupon');
const { revisarLoPedido, consultarMenu, calcular, vistaPrevia, PedidoInvalido } = require('../servicios/cotizacion');
const { avisar, avisarComprobante, notificar } = require('../servicios/avisos');
const { cambiarEstado, CambioInvalido, responderError, destinoAlPagar } = require('../servicios/estados');
const { avanzarReparto } = require('../servicios/reparto');
const { avanzarComoSoporte } = require('../servicios/atencion');
const { restauranteDe } = require('../servicios/restaurantes');
const { anotarCambio } = require('../servicios/eventos-vivo');
const { paraCliente, paraAdmin } = require('../servicios/vistas');
const { nuevoPin } = require('../servicios/pin');
const comprobantes = require('../servicios/comprobantes');
const { comprobanteDe } = require('../servicios/comprobante');
const { pdfDe } = require('../servicios/comprobante-pdf');
const { clienteDe } = require('../servicios/correos-pedido');
const { conPersonas } = require('../servicios/usuarios');
const { resenaDe } = require('../servicios/resenas');
const { reclamoDe } = require('../servicios/reclamos');
const { responderFallo, esUuid } = require('../servicios/interno');

const METODOS_PAGO = ['cash', 'card', 'transfer'];
const OPCIONES_ENTREGA = ['hand', 'door', 'outside'];
const esTexto = (valor, maximo) => typeof valor === 'string' && valor.trim().length > 0 && valor.length <= maximo;
const esTextoOpcional = (valor, maximo) => valor == null || (typeof valor === 'string' && valor.length <= maximo);

// Devuelve el motivo por el que el pedido no es válido, o null
const revisarPedido = (datos) => {
  const { payment_method, special_instructions, delivery_address: dir, request_id: requestId } = datos;
  const { fulfillment = 'delivery', delivery_option: opcion = 'hand', delivery_instructions, expected_total: esperado } = datos;
  const motivo = revisarLoPedido(datos);
  if (motivo) return motivo;
  if (fulfillment === 'delivery') {
    if (!dir || !esTexto(dir.street, 255) || !esTexto(dir.city, 100)
      || !esTextoOpcional(dir.postal_code, 20) || !esTextoOpcional(dir.reference, 255)) {
      return 'Debe proporcionar una dirección de entrega válida';
    }
    if (!OPCIONES_ENTREGA.includes(opcion)) return 'La opción de entrega no es válida';
    if (!esTextoOpcional(delivery_instructions, 300)) return 'Las instrucciones de entrega son demasiado largas';
  }
  if (payment_method != null && !METODOS_PAGO.includes(payment_method)) return 'Método de pago inválido';
  if (fulfillment === 'delivery' && opcion === 'door' && (payment_method ?? 'cash') === 'cash') {
    return 'Para dejar el pedido en la puerta hay que pagarlo antes: elige tarjeta o transferencia';
  }
  if (!esTextoOpcional(special_instructions, 1000)) return 'Las instrucciones son demasiado largas';
  if (esperado != null && typeof esperado !== 'number') return 'El total esperado no es válido';
  if (requestId != null && !esUuid(requestId)) return 'Petición inválida';
  return null;
};

// El checkout manda un request_id. Si la respuesta se perdió y se repite, el pedido ya existe: se devuelve ese.
const buscarRepetido = async (userId, requestId) => (requestId
  ? (await pool.query('SELECT * FROM orders WHERE user_id = $1 AND request_id = $2', [userId, requestId])).rows[0] : undefined);

const responderCreado = (res, codigo, order) => res.status(codigo).json({
  message: 'Orden creada exitosamente',
  order: {
    id: order.id,
    status: order.status,
    restaurant_id: order.restaurant_id,
    restaurant_name: order.restaurant_name,
    subtotal: parseFloat(order.subtotal),
    discount_amount: parseFloat(order.discount_amount),
    delivery_fee: parseFloat(order.delivery_fee),
    tax: parseFloat(order.tax),
    tip_amount: parseFloat(order.tip_amount),
    total: parseFloat(order.total),
    payment_method: order.payment_method,
    fulfillment: order.fulfillment,
    scheduled_for: order.scheduled_for,
    street: order.street,
    city: order.city,
    created_at: order.created_at
  }
});

// ============================================
// COTIZAR: EL DESGLOSE ANTES DE PAGAR
// ============================================
const responderInvalido = (res, error, mensaje) => {
  if (error instanceof PedidoInvalido) return res.status(400).json({ error: error.message, ...error.datos });
  responderFallo(res, error, mensaje);
};

const quoteOrder = async (req, res) => {
  const motivo = revisarLoPedido(req.body);
  if (motivo) return res.status(400).json({ error: motivo });
  try {
    res.json({ quote: await vistaPrevia(pool, req.body, req.user.userId) });
  } catch (error) {
    responderInvalido(res, error, 'Error al calcular el pedido');
  }
};

// ============================================
// CREAR ORDEN
// ============================================
// Los precios, el descuento, la comisión y el estado que pudiera traer la petición se ignoran: los pone el servidor.
const createOrder = async (req, res) => {
  const motivo = revisarPedido(req.body);
  if (motivo) return res.status(400).json({ error: motivo });

  const { userId } = req.user;
  const { special_instructions, delivery_address: dir, couponId, request_id: requestId, expected_total: esperado } = req.body;
  const metodo = req.body.payment_method || 'cash';
  const retiro = req.body.fulfillment === 'pickup';
  const opcion = retiro ? null : req.body.delivery_option || 'hand';
  const programado = req.body.scheduled_for ?? null;

  // El menú se consulta antes de abrir la transacción: si no responde, no se ha guardado nada
  let menu;
  try {
    const repetido = await buscarRepetido(userId, requestId);
    if (repetido) return responderCreado(res, 200, repetido);
    menu = await consultarMenu(req.body);
  } catch (error) {
    return responderInvalido(res, error, 'Error al crear orden');
  }
  if (menu.motivo) return res.status(400).json({ error: menu.motivo });
  const { restaurante, pedidos } = menu;

  const client = await pool.connect();
  let order;
  try {
    await client.query('BEGIN');
    const { cupon, cobro } = await calcular(client, menu, req.body, userId, { bloquear: true });

    // Un precio cambió desde que vio el desglose: se le enseña el nuevo antes de cobrar nada
    if (esperado != null && esperado !== cobro.total) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: `El total cambió de $${esperado.toFixed(2)} a $${cobro.total.toFixed(2)}. Revísalo antes de continuar`,
        quote: await vistaPrevia(pool, req.body, userId)
      });
    }

    // En efectivo le llega ya al restaurante. Con tarjeta o transferencia, cuando esté pagado
    const estado = metodo !== 'cash' ? 'pending' : programado ? 'scheduled' : 'placed';
    ({ rows: [order] } = await client.query(
      `INSERT INTO orders
       (user_id, status, placed_at, subtotal, delivery_fee, tax, total, payment_method, special_instructions,
        street, city, postal_code, reference, coupon_id, discount_amount, restaurant_id, request_id,
        restaurant_name, fulfillment, delivery_option, delivery_instructions, scheduled_for, delivery_pin,
        tax_rate, commission_rate, coupon_funded_by, tip_amount, commission_amount, courier_fee, restaurant_payout, platform_net)
       VALUES ($1, $2::varchar, CASE WHEN $2::varchar = 'placed' THEN NOW() END, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
        $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30)
       RETURNING *`,
      [
        userId, estado, cobro.subtotal, cobro.envio, cobro.iva, cobro.total, metodo, special_instructions || null,
        ...(retiro ? [null, null, null, null] : [dir.street, dir.city, dir.postal_code || '', dir.reference || '']),
        cupon?.id ?? null, cobro.descuento, restaurante.id, requestId || null,
        restaurante.name, retiro ? 'pickup' : 'delivery', opcion, (!retiro && req.body.delivery_instructions) || null, programado,
        opcion === 'door' ? null : nuevoPin(),
        restaurante.tax_rate, restaurante.commission_rate, cupon && (cupon.restaurant_id ? 'restaurant' : 'platform'),
        cobro.propina, cobro.comision, cobro.paraRepartidor, cobro.paraRestaurante, cobro.paraPlataforma
      ]
    ));

    for (const { producto, cantidad, extras, total } of pedidos) {
      const { rows: [{ id: orderItemId }] } = await client.query(
        `INSERT INTO order_items
         (order_id, product_id, product_name, quantity, unit_price, subtotal, preparation_minutes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [order.id, producto.id, producto.name, cantidad, producto.price, total, producto.preparation_time]
      );
      for (const extra of extras) {
        await client.query(
          'INSERT INTO order_item_extras (order_item_id, extra_id, name, price) VALUES ($1, $2, $3, $4)',
          [orderItemId, extra.id, extra.name, extra.price]
        );
      }
    }

    // Registrar el uso del cupón junto con el pedido: o se guardan los dos, o ninguno
    if (cupon) {
      await client.query(
        `INSERT INTO coupon_usage (coupon_id, user_id, order_id, discount_amount)
         VALUES ($1, $2, $3, $4)`,
        [cupon.id, userId, order.id, cupon.type === 'free_shipping' ? cobro.paraRepartidor : cobro.descuento]
      );
      await client.query('UPDATE coupons SET current_uses = current_uses + 1 WHERE id = $1', [cupon.id]);
    }
    await anotarCambio(client, order);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    // Dos peticiones iguales a la vez: la segunda choca con la primera y devuelve su pedido
    const repetido = await buscarRepetido(userId, requestId).catch(() => null);
    if (repetido) return responderCreado(res, 200, repetido);
    if (error instanceof CuponInvalido) return res.status(400).json({ error: error.message });
    return responderFallo(res, error, 'Error al crear orden');
  } finally {
    client.release();
  }

  if (!retiro) await guardarDireccion(userId, dir);
  await avisar(order, 'created');
  responderCreado(res, 201, order);
};

/** Guarda la dirección si es nueva. Si falla, el pedido ya está hecho: no pasa nada. */
const guardarDireccion = async (userId, { street, city, postal_code: postal, reference }) => {
  try {
    await pool.query(
      `INSERT INTO addresses (user_id, street, city, postal_code, reference, is_default)
       SELECT $1, $2::varchar, $3::varchar, $4::varchar, $5, NOT EXISTS (SELECT 1 FROM addresses WHERE user_id = $1)
       WHERE NOT EXISTS (SELECT 1 FROM addresses WHERE user_id = $1 AND street = $2 AND city = $3 AND COALESCE(postal_code, '') = COALESCE($4, ''))`,
      [userId, street, city, postal || '', reference || '']
    );
  } catch (error) {
    console.error('Error al guardar la dirección:', error.message);
  }
};

// ============================================
// OBTENER ÓRDENES DEL USUARIO
// ============================================
const getUserOrders = async (req, res) => {
  try {
    const { status } = req.query;
    const { rows } = await pool.query(
      'SELECT * FROM orders WHERE user_id = $1 AND ($2::text IS NULL OR status = $2) ORDER BY created_at DESC',
      [req.user.userId, status || null]
    );
    const orders = await conPersonas(rows, { delivery_person_id: { delivery_person_name: 'name', delivery_person_phone: 'phone' } });
    res.json({
      orders: orders.map((o) => ({
        ...paraCliente(o), delivery_person_name: o.delivery_person_name, delivery_person_phone: o.delivery_person_phone,
        ...(o.payment_method === 'transfer' && o.status === 'pending' && { has_receipt: comprobantes.existe(o.id) })
      })),
      total: orders.length
    });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener órdenes');
  }
};

// ============================================
// OBTENER ORDEN POR ID (con items)
// ============================================
/** Qué pasará si el administrador aprueba ahora esta transferencia, cuando ya no se puede atender. */
const avisoAlAprobar = async (order) => {
  if (order.status !== 'pending' || order.payment_method !== 'transfer' || order.fulfillment === null) return null;
  const { estado, motivo } = destinoAlPagar(order, await restauranteDe(order));
  return estado === 'cancelled' ? `Si apruebas el pago ahora, el pedido se cancelará y habrá que devolver el dinero. ${motivo}` : null;
};

const itemsDe = async (orderId) => (await pool.query(
  `SELECT oi.id, oi.product_id, oi.product_name, oi.quantity, oi.unit_price, oi.subtotal,
          (SELECT json_agg(json_build_object('id', oie.id, 'name', oie.name, 'price', oie.price))
           FROM order_item_extras oie
           WHERE oie.order_item_id = oi.id) as extras
   FROM order_items oi
   WHERE oi.order_id = $1
   ORDER BY oi.product_name, oi.id`, [orderId])).rows;

const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, role } = req.user;
    const esAdmin = role === 'admin';
    if (!esUuid(id)) return res.status(404).json({ error: 'Orden no encontrada' });

    // El administrador ve cualquiera; los demás, solo los que pidieron ellos
    const { rows } = await pool.query('SELECT * FROM orders WHERE id = $1 AND ($2 OR user_id = $3)', [id, esAdmin, userId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Orden no encontrada' });
    if (esAdmin) console.log(`[AUDIT] Admin ${userId} accediendo al pedido ${id}`);

    const [fila] = await conPersonas(rows, {
      user_id: { user_name: 'name', user_email: 'email', user_phone: 'phone' },
      delivery_person_id: { delivery_person_name: 'name', delivery_person_phone: 'phone' }
    });
    const { user_name, user_email, user_phone, delivery_person_name, delivery_person_phone } = fila;
    const order = {
      ...(esAdmin && { ...paraAdmin(fila), approval_warning: await avisoAlAprobar(fila).catch(() => null) }),
      ...(fila.user_id === userId && paraCliente(fila)),
      user_name, user_email, user_phone, delivery_person_name, delivery_person_phone,
      items: await itemsDe(id)
    };
    if (order.status === 'delivered') [order.review, order.issue] = await Promise.all([resenaDe(id), reclamoDe(id)]);
    if (order.payment_method === 'transfer') order.has_receipt = comprobantes.existe(order.id);
    if (order.fulfillment === 'pickup') { // a dónde ir a retirarlo
      const local = await restauranteDe(fila).catch(() => null);
      order.restaurant_address = local && [local.address, local.city].filter(Boolean).join(', ');
    }
    res.json({ order });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener orden');
  }
};

// ============================================
// ACTUALIZAR ESTADO DE ORDEN
// ============================================
// La misma acción que /api/admin/orders/:id/status y /api/delivery/*, según quién la pida
const updateOrderStatus = async (req, res) => {
  const { userId, role } = req.user;
  try {
    const order = role === 'admin'
      ? await avanzarComoSoporte(req.params.id, req.body, userId)
      : await avanzarReparto(req.params.id, req.body.status, { courierId: userId, pin: req.body.pin });
    res.json({ message: 'Estado actualizado exitosamente', order });
  } catch (error) {
    responderError(res, error, 'Error al actualizar estado');
  }
};

// ============================================
// CANCELAR ORDEN Y CONFIRMAR ENTREGA (CLIENTE)
// ============================================
const delCliente = (userId) => (o) => { if (o.user_id !== userId) throw new CambioInvalido(404, 'Pedido no encontrado'); };

const cancelOrder = async (req, res) => {
  const { userId } = req.user;
  try {
    const order = await cambiarEstado(req.params.id, 'cancelled', {
      rol: 'customer',
      por: userId,
      revisar: (o) => {
        delCliente(userId)(o);
        if (['preparing', 'ready', 'delivering'].includes(o.status)) {
          throw new CambioInvalido(400, 'El restaurante ya aceptó tu pedido y no se puede cancelar');
        }
      },
      motivo: 'Cancelado por el cliente'
    });
    res.json({ message: 'Orden cancelada exitosamente', order: paraCliente(order) });
  } catch (error) {
    responderError(res, error, 'Error al cancelar orden');
  }
};

// Solo en los pedidos anteriores a que hubiera PIN: lo decide QUIEN_PUEDE en servicios/estados.js
const confirmDelivery = async (req, res) => {
  const { userId } = req.user;
  try {
    const order = await cambiarEstado(req.params.id, 'delivered', {
      rol: 'customer', por: userId, revisar: delCliente(userId), notas: 'Entrega confirmada por el cliente'
    });
    res.json({ message: 'Entrega confirmada exitosamente', order: paraCliente(order) });
  } catch (error) {
    responderError(res, error, 'Error al confirmar entrega');
  }
};

// ============================================
// OTRO PIN
// ============================================
// Lo pide el cliente, o un administrador por él. El administrador no lo ve: el PIN es solo del cliente.
const renewPin = async (req, res) => {
  const { userId, role } = req.user;
  try {
    const { rows: [order] } = esUuid(req.params.id) ? await pool.query(
      `UPDATE orders SET delivery_pin = $1, pin_attempts = 0
       WHERE id = $2 AND ($3 OR user_id = $4) AND delivery_pin IS NOT NULL AND status NOT IN ('delivered', 'cancelled')
       RETURNING *`, [nuevoPin(), req.params.id, role === 'admin', userId]) : { rows: [] };
    if (!order) return res.status(404).json({ error: 'Este pedido no tiene un PIN que cambiar' });
    if (order.user_id === userId) return res.json({ message: 'Tienes un PIN nuevo', delivery_pin: order.delivery_pin });
    await notificar(order.user_id, 'pin_renewed', '🔑 PIN nuevo', 'tiene un PIN nuevo. Míralo en el detalle', order);
    res.json({ message: 'PIN cambiado. El cliente ya puede ver el nuevo en su pedido' });
  } catch (error) {
    responderFallo(res, error, 'Error al cambiar el PIN');
  }
};

// ============================================
// OBTENER ESTADÍSTICAS DE PEDIDOS DE UN USUARIO
// ============================================
const getUserOrderStats = async (req, res) => {
  try {
    const { userId } = req.params;

    if (req.user.role !== 'admin' && req.user.userId !== userId) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    // Obtener estadísticas generales
    const statsResult = await pool.query(
      `SELECT
        COUNT(*) as total_orders,
        COALESCE(SUM(total), 0) as total_spent,
        COALESCE(AVG(total), 0) as average_order,
        MAX(created_at) as last_order_date
       FROM orders
       WHERE user_id = $1 AND status != 'cancelled'`,
      [userId]
    );

    const stats = statsResult.rows[0];

    res.json({
      success: true,
      stats: {
        totalOrders: parseInt(stats.total_orders),
        totalSpent: parseFloat(stats.total_spent),
        averageOrder: parseFloat(stats.average_order),
        lastOrderDate: stats.last_order_date
      }
    });

  } catch (error) {
    responderFallo(res, error, 'Error al obtener estadísticas');
  }
};

// ============================================
// COMPROBANTE DE TRANSFERENCIA
// ============================================
// Subirlo no confirma nada: solo lo hace un administrador, en controladores/administracion.js.
const uploadReceipt = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // El pedido queda bloqueado: no se puede cambiar el archivo mientras se confirma el pago
    const { rows: [order] } = await client.query(
      'SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.params.id, req.user.userId]
    );
    if (!order) throw new CambioInvalido(404, 'Pedido no encontrado');
    if (order.payment_method !== 'transfer') throw new CambioInvalido(400, 'Este pedido no se paga por transferencia');
    if (order.status !== 'pending' || order.payment_status !== 'pending') {
      throw new CambioInvalido(400, 'Este pedido ya no admite comprobantes');
    }
    const declarado = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const { error, limpio } = comprobantes.revisar(req.body, declarado);
    if (error) throw new CambioInvalido(400, error);

    comprobantes.guardar(order.id, limpio);
    await client.query('COMMIT');
    await avisarComprobante(order);
    res.status(201).json({ message: 'Comprobante recibido. Te avisaremos cuando confirmemos el pago.' });
  } catch (error) {
    await client.query('ROLLBACK');
    responderError(res, error, 'Error al guardar el comprobante');
  } finally {
    client.release();
  }
};

const getReceipt = async (req, res) => {
  try {
    const { rows: [order] } = await pool.query('SELECT id, user_id FROM orders WHERE id = $1', [req.params.id]);
    const permitido = order && (req.user.role === 'admin' || order.user_id === req.user.userId);
    const archivo = permitido && comprobantes.leer(order.id);
    if (!archivo) return res.status(404).json({ error: 'Comprobante no encontrado' });
    comprobantes.enviarArchivo(res, archivo, `comprobante-${order.id.slice(0, 8)}`);
  } catch (error) {
    responderError(res, error, 'Error al leer el comprobante');
  }
};

// ============================================
// COMPROBANTE DEL PEDIDO EN PDF
// ============================================
// El mismo que va en el correo. Solo de lo entregado, y solo para quien lo pidió o un administrador.
const getSummaryPdf = async (req, res) => {
  try {
    const { rows: [order] } = await pool.query(
      "SELECT * FROM orders WHERE id = $1 AND status = 'delivered' AND ($2 OR user_id = $3)", [req.params.id, req.user.role === 'admin', req.user.userId]);
    if (!order) return res.status(404).json({ error: 'Comprobante no encontrado' });
    const c = await comprobanteDe(order, await clienteDe(order));
    comprobantes.enviarArchivo(res, { contenido: await pdfDe(c), mime: 'application/pdf', ext: 'pdf' }, `comprobante-${c.numero}`);
  } catch (error) {
    responderFallo(res, error, 'Error al crear el comprobante');
  }
};

module.exports = {
  quoteOrder,
  createOrder,
  getUserOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
  confirmDelivery,
  renewPin,
  getUserOrderStats,
  uploadReceipt,
  getReceipt,
  getSummaryPdf
};