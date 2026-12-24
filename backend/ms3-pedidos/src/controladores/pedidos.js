const pool = require('../configuracion/base-de-datos');
const { calcularDescuento, CuponInvalido } = require('../servicios/reglas-cupon');
const { IVA, ENVIO, centavos, calcularTotales } = require('../servicios/precios');
const { avisar, avisarComprobante } = require('../servicios/avisos');
const { cambiarEstado, CambioInvalido, responderError, revisarCambioDeAdmin } = require('../servicios/estados');
const comprobantes = require('../servicios/comprobantes');
const { conPersonas } = require('../servicios/usuarios');
const { pedir, responderFallo, esUuid } = require('../servicios/interno');

const METODOS_PAGO = ['cash', 'card', 'transfer'];
const MAX_POR_PRODUCTO = 50;
const MAX_PRODUCTOS = 50;
const esTexto = (valor, maximo) => typeof valor === 'string' && valor.trim().length > 0 && valor.length <= maximo;
const esTextoOpcional = (valor, maximo) => valor == null || (typeof valor === 'string' && valor.length <= maximo);

// Devuelve el motivo por el que el pedido no es válido, o null
const revisarPedido = ({ items, payment_method, special_instructions, delivery_address: dir, couponId, request_id: requestId }) => {
  if (!Array.isArray(items) || items.length === 0) return 'Debe incluir al menos un producto';
  if (items.length > MAX_PRODUCTOS) return `No se pueden pedir más de ${MAX_PRODUCTOS} productos distintos`;
  for (const item of items) {
    if (!item || !esUuid(item.product_id)) return 'Producto inválido';
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_POR_PRODUCTO) {
      return `La cantidad debe ser un número entero entre 1 y ${MAX_POR_PRODUCTO}`;
    }
    if (item.extras != null && !(Array.isArray(item.extras) && item.extras.every(esUuid))) return 'Extras inválidos';
  }
  if (!dir || !esTexto(dir.street, 255) || !esTexto(dir.city, 100)
    || !esTextoOpcional(dir.postal_code, 20) || !esTextoOpcional(dir.reference, 255)) {
    return 'Debe proporcionar una dirección de entrega válida';
  }
  if (payment_method != null && !METODOS_PAGO.includes(payment_method)) return 'Método de pago inválido';
  if (!esTextoOpcional(special_instructions, 1000)) return 'Las instrucciones son demasiado largas';
  if (couponId != null && !esUuid(couponId)) return 'Cupón no válido';
  if (requestId != null && !esUuid(requestId)) return 'Petición inválida';
  return null;
};

class PedidoInvalido extends Error {}

/** Pregunta al menú por los productos y calcula su precio. Lanza PedidoInvalido si alguno no se puede pedir. */
const consultarProductos = async (items) => {
  const { productos, extras } = await pedir('menu', '/productos/consulta', {
    metodo: 'POST',
    cuerpo: { productos: items.map((i) => i.product_id), extras: items.flatMap((i) => i.extras || []) }
  });
  const porId = new Map(productos.map((p) => [p.id, p]));
  const validados = items.map((item) => {
    const producto = porId.get(item.product_id.toLowerCase());
    if (!producto?.disponible) {
      throw new PedidoInvalido('Un producto de tu carrito ya no está disponible. Quítalo e inténtalo de nuevo');
    }
    const pedidos = new Set((item.extras || []).map((id) => id.toLowerCase()));
    const elegidos = extras.filter((e) => pedidos.has(e.id) && e.product_id === producto.id && e.disponible);
    if (elegidos.length !== pedidos.size) throw new PedidoInvalido('Alguno de los extras ya no está disponible');
    const precioExtras = elegidos.reduce((suma, e) => suma + parseFloat(e.price), 0);
    return { producto, cantidad: item.quantity, extras: elegidos, total: (parseFloat(producto.price) + precioExtras) * item.quantity };
  });
  if (new Set(validados.map((v) => v.producto.restaurant_id)).size > 1) {
    throw new PedidoInvalido('Todos los productos del pedido deben ser del mismo restaurante');
  }
  return validados;
};

// El checkout manda un request_id. Si la respuesta se perdió y se repite, el pedido ya existe: se devuelve ese.
const buscarRepetido = async (userId, requestId) => (requestId
  ? (await pool.query('SELECT * FROM orders WHERE user_id = $1 AND request_id = $2', [userId, requestId])).rows[0] : undefined);

const responderCreado = (res, codigo, order) => res.status(codigo).json({
  message: 'Orden creada exitosamente',
  order: {
    id: order.id,
    status: order.status,
    subtotal: parseFloat(order.subtotal),
    delivery_fee: parseFloat(order.delivery_fee),
    tax: parseFloat(order.tax),
    total: parseFloat(order.total),
    payment_method: order.payment_method,
    street: order.street,
    city: order.city,
    created_at: order.created_at
  }
});

// ============================================
// CREAR ORDEN
// ============================================
const createOrder = async (req, res) => {
  const motivo = revisarPedido(req.body);
  if (motivo) {
    return res.status(400).json({ error: motivo });
  }

  const { userId } = req.user;
  // req.body.discountAmount se ignora a propósito: el descuento lo calcula el servidor.
  const { items, payment_method, special_instructions, delivery_address, couponId, request_id: requestId } = req.body;

  // El menú se consulta antes de abrir la transacción: si no responde, no se ha guardado nada
  let productos;
  try {
    const repetido = await buscarRepetido(userId, requestId);
    if (repetido) return responderCreado(res, 200, repetido);
    productos = await consultarProductos(items);
  } catch (error) {
    if (error instanceof PedidoInvalido) return res.status(400).json({ error: error.message });
    return responderFallo(res, error, 'Error al crear orden');
  }
  const restaurantId = productos[0].producto.restaurant_id;
  const subtotal = centavos(productos.reduce((suma, p) => suma + p.total, 0));

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // La fila del cupón queda bloqueada hasta el COMMIT: dos pedidos a la vez no pueden gastarlo dos veces
    let discount = 0;
    let envioGratis = false;
    if (couponId) {
      const { rows: [cupon] } = await client.query('SELECT * FROM coupons WHERE id = $1 FOR UPDATE', [couponId]);
      if (cupon?.restaurant_id && cupon.restaurant_id !== restaurantId) throw new CuponInvalido('Este cupón es de otro restaurante');
      ({ descuento: discount, envioGratis } = await calcularDescuento(client, cupon, userId, subtotal));
    }

    // Calcular totales
    const { envio: deliveryFee, iva: tax, total } = calcularTotales(subtotal, discount, envioGratis);

    // Crear la orden (con campos de cupón)
    const orderResult = await client.query(
      `INSERT INTO orders
       (user_id, status, subtotal, delivery_fee, tax, total, payment_method, special_instructions,
        street, city, postal_code, reference, coupon_id, discount_amount, restaurant_id, request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING *`,
      [
        userId,
        'pending',
        subtotal,
        deliveryFee,
        tax,
        total,
        payment_method || 'cash',
        special_instructions || null,
        delivery_address.street,
        delivery_address.city,
        delivery_address.postal_code || '',
        delivery_address.reference || '',
        couponId || null,
        discount,
        restaurantId,
        requestId || null
      ]
    );

    const order = orderResult.rows[0];

    // Insertar items de la orden
    for (const { producto, cantidad, extras, total: totalItem } of productos) {
      const { rows: [{ id: orderItemId }] } = await client.query(
        `INSERT INTO order_items
         (order_id, product_id, product_name, quantity, unit_price, subtotal, preparation_minutes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [order.id, producto.id, producto.name, cantidad, producto.price, centavos(totalItem), producto.preparation_time]
      );
      for (const extra of extras) {
        await client.query(
          'INSERT INTO order_item_extras (order_item_id, extra_id, name, price) VALUES ($1, $2, $3, $4)',
          [orderItemId, extra.id, extra.name, extra.price]
        );
      }
    }

    // Registrar el uso del cupón junto con el pedido: o se guardan los dos, o ninguno
    if (couponId) {
      await client.query(
        `INSERT INTO coupon_usage (coupon_id, user_id, order_id, discount_amount)
         VALUES ($1, $2, $3, $4)`,
        [couponId, userId, order.id, envioGratis ? ENVIO : discount]
      );
      await client.query('UPDATE coupons SET current_uses = current_uses + 1 WHERE id = $1', [couponId]);
    }

    await client.query('COMMIT');

    // Guardar dirección automáticamente si no existe
    try {

      // Verificar si ya existe una dirección idéntica
      const existingAddress = await pool.query(
        `SELECT id FROM addresses
         WHERE user_id = $1
         AND street = $2
         AND city = $3
         AND COALESCE(postal_code, '') = COALESCE($4, '')
         LIMIT 1`,
        [userId, delivery_address.street, delivery_address.city, delivery_address.postal_code || '']
      );

      if (existingAddress.rows.length === 0) {

        // Verificar si el usuario tiene direcciones
        const userAddressesCount = await pool.query(
          'SELECT COUNT(*) as count FROM addresses WHERE user_id = $1',
          [userId]
        );

        const isFirstAddress = parseInt(userAddressesCount.rows[0].count) === 0;

        await pool.query(
          `INSERT INTO addresses (user_id, street, city, postal_code, reference, is_default)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [userId, delivery_address.street, delivery_address.city, delivery_address.postal_code, delivery_address.reference, isFirstAddress]
        );

      }
    } catch (addressError) {
      // No fallar la orden si hay error al guardar la dirección
      console.error('⚠️  [Order] Error al guardar dirección (no crítico):', addressError.message);
    }

    await avisar(order, 'created');

    responderCreado(res, 201, order);

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    // Dos peticiones iguales a la vez: la segunda choca con la primera y devuelve su pedido
    const repetido = await buscarRepetido(userId, requestId).catch(() => null);
    if (repetido) return responderCreado(res, 200, repetido);
    if (error instanceof CuponInvalido) {
      return res.status(400).json({ error: error.message });
    }
    responderFallo(res, error, 'Error al crear orden');
  } finally {
    client.release();
  }
};

// ============================================
// OBTENER ÓRDENES DEL USUARIO
// ============================================
const getUserOrders = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { status } = req.query;

    let query = `
      SELECT
        o.id, o.status, o.subtotal, o.delivery_fee, o.tax, o.total,
        o.payment_method, o.payment_status, o.discount_amount, o.created_at, o.estimated_delivery,
        o.street, o.city, o.postal_code, o.reference,
        o.confirmed_at, o.preparing_at, o.ready_at, o.picked_up_at, o.delivered_at, o.delivery_person_id
      FROM orders o
      WHERE o.user_id = $1
    `;

    const values = [userId];

    if (status) {
      query += ' AND o.status = $2';
      values.push(status);
    }

    query += ' ORDER BY o.created_at DESC';

    const result = await pool.query(query, values);
    const orders = await conPersonas(result.rows, {
      delivery_person_id: { delivery_person_name: 'name', delivery_person_phone: 'phone' }
    });

    res.json({
      orders: orders.map(({ delivery_person_id, ...order }) => order),
      total: orders.length
    });

  } catch (error) {
    responderFallo(res, error, 'Error al obtener órdenes');
  }
};

// ============================================
// OBTENER ORDEN POR ID (con items)
// ============================================
const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const userRole = req.user.role;

    // Si es admin, puede ver cualquier pedido
    // Si es customer, solo puede ver sus propios pedidos
    const params = userRole === 'admin' ? [id] : [id, userId];
    const query = `SELECT * FROM orders WHERE id = $1${userRole === 'admin' ? '' : ' AND user_id = $2'}`;

    // Log de auditoría para admins
    if (userRole === 'admin') {
      console.log(`[AUDIT] Admin ${userId} accediendo al pedido ${id}`);
    }

    const orderResult = await pool.query(query, params);

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Orden no encontrada' });
    }

    const [order] = await conPersonas(orderResult.rows, {
      user_id: { user_name: 'name', user_email: 'email', user_phone: 'phone' },
      delivery_person_id: { delivery_person_name: 'name', delivery_person_phone: 'phone', delivery_person_email: 'email' }
    });

    // Obtener items de la orden
    const itemsResult = await pool.query(
      `SELECT oi.*,
              (SELECT json_agg(json_build_object('id', oie.id, 'name', oie.name, 'price', oie.price))
               FROM order_item_extras oie
               WHERE oie.order_item_id = oi.id) as extras
       FROM order_items oi
       WHERE oi.order_id = $1`,
      [id]
    );

    order.items = itemsResult.rows;
    if (order.payment_method === 'transfer') order.has_receipt = comprobantes.existe(order.id);

    res.json({ order });

  } catch (error) {
    responderFallo(res, error, 'Error al obtener orden');
  }
};

// ============================================
// ACTUALIZAR ESTADO DE ORDEN
// ============================================
const ESTADO_PREVIO_REPARTO = { delivering: 'ready', delivered: 'delivering' };

const updateOrderStatus = async (req, res) => {
  const { id } = req.params;
  const { status, notes } = req.body;
  const { userId, role } = req.user;
  const permitidos = role === 'admin' ? ['confirmed', 'preparing', 'ready', 'cancelled'] : Object.keys(ESTADO_PREVIO_REPARTO);

  if (!permitidos.includes(status)) {
    return res.status(400).json({ error: 'No puedes poner ese estado' });
  }

  const revisarReparto = (order) => {
    if (order.delivery_person_id !== userId) throw new CambioInvalido(403, 'Este pedido no está asignado a ti');
    if (order.status !== ESTADO_PREVIO_REPARTO[status]) throw new CambioInvalido(400, 'El pedido no está en el estado necesario para ese cambio');
  };

  try {
    const order = await cambiarEstado(id, status, {
      revisar: role === 'admin' ? revisarCambioDeAdmin(status) : revisarReparto,
      por: userId,
      notas: esTexto(notes, 1000) ? notes : null
    });
    res.json({ message: 'Estado actualizado exitosamente', order });
  } catch (error) {
    responderError(res, error, 'Error al actualizar estado');
  }
};

// ============================================
// CANCELAR ORDEN
// ============================================
const cancelOrder = async (req, res) => {
  const { userId } = req.user;
  try {
    const order = await cambiarEstado(req.params.id, 'cancelled', {
      revisar: (o) => {
        if (o.user_id !== userId || !['pending', 'confirmed'].includes(o.status)) {
          throw new CambioInvalido(400, 'No se puede cancelar la orden. Ya está en proceso o no existe.');
        }
      },
      por: userId,
      notas: 'Cancelado por el cliente'
    });
    res.json({ message: 'Orden cancelada exitosamente', order });
  } catch (error) {
    responderError(res, error, 'Error al cancelar orden');
  }
};

// ============================================
// CONFIRMAR ENTREGA (CLIENTE)
// ============================================
const confirmDelivery = async (req, res) => {
  const { userId } = req.user;
  try {
    const order = await cambiarEstado(req.params.id, 'delivered', {
      revisar: (o) => {
        if (o.user_id !== userId || o.status !== 'delivering') {
          throw new CambioInvalido(400, 'No se puede confirmar la entrega. El pedido no está en camino o no existe.');
        }
      },
      por: userId,
      notas: 'Entrega confirmada por el cliente'
    });
    res.json({ message: 'Entrega confirmada exitosamente', order });
  } catch (error) {
    responderError(res, error, 'Error al confirmar entrega');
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
// PRECIOS QUE NO DEPENDEN DEL PRODUCTO
// ============================================
const getPricing = (req, res) => res.json({ tax_rate: IVA, delivery_fee: ENVIO });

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
    res.set({
      'Content-Type': archivo.mime,
      'Content-Disposition': `${archivo.ext === 'pdf' ? 'attachment' : 'inline'}; filename="comprobante-${order.id.slice(0, 8)}.${archivo.ext}"`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store'
    });
    res.send(archivo.contenido);
  } catch (error) {
    responderError(res, error, 'Error al leer el comprobante');
  }
};

module.exports = {
  createOrder,
  getUserOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
  confirmDelivery,
  getUserOrderStats,
  getPricing,
  uploadReceipt,
  getReceipt
};