const pool = require('../config/database');
const { calcularDescuento, CuponInvalido } = require('./cuponReglas');
const { IVA, ENVIO, centavos, calcularTotales } = require('../servicios/precios');
const { avisar, avisarComprobante } = require('../servicios/avisos');
const { cambiarEstado, CambioInvalido, responderError, revisarCambioDeAdmin } = require('../servicios/estados');
const comprobantes = require('../servicios/comprobantes');

const METODOS_PAGO = ['cash', 'card', 'transfer'];
const MAX_POR_PRODUCTO = 50;
const MAX_PRODUCTOS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esUuid = (valor) => typeof valor === 'string' && UUID.test(valor);
const esTexto = (valor, maximo) => typeof valor === 'string' && valor.trim().length > 0 && valor.length <= maximo;
const esTextoOpcional = (valor, maximo) => valor == null || (typeof valor === 'string' && valor.length <= maximo);

// Devuelve el motivo por el que el pedido no es válido, o null
const revisarPedido = ({ items, payment_method, special_instructions, delivery_address: dir, couponId }) => {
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
  return null;
};

// Columna antigua, sin uso: no sale en ninguna respuesta
const sinTokenDePago = ({ payment_token, ...order }) => order;

// ============================================
// CREAR ORDEN
// ============================================
const createOrder = async (req, res) => {
  const motivo = revisarPedido(req.body);
  if (motivo) {
    return res.status(400).json({ error: motivo });
  }

  const client = await pool.connect();

  try {
    const userId = req.user.userId;
    // req.body.discountAmount se ignora a propósito: el descuento lo calcula el servidor.
    const { items, payment_method, special_instructions, delivery_address, couponId } = req.body;

    await client.query('BEGIN');

    // Calcular subtotal y validar productos
    let subtotal = 0;
    const validatedItems = [];

    for (const item of items) {
      // Obtener información del producto
      const productResult = await client.query(
        `SELECT p.* FROM products p LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.id = $1 AND p.is_available = true AND COALESCE(c.is_active, true)`,
        [item.product_id]
      );

      if (productResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'Un producto de tu carrito ya no está disponible. Quítalo e inténtalo de nuevo'
        });
      }

      const product = productResult.rows[0];
      let itemPrice = parseFloat(product.price);

      // Calcular precio de extras
      let extrasPrice = 0;
      const itemExtras = [];

      if (item.extras && item.extras.length > 0) {
        const extrasResult = await client.query(
          'SELECT * FROM product_extras WHERE id = ANY($1) AND product_id = $2 AND is_available = true',
          [item.extras, item.product_id]
        );

        if (extrasResult.rows.length !== new Set(item.extras).size) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Alguno de los extras ya no está disponible' });
        }

        for (const extra of extrasResult.rows) {
          extrasPrice += parseFloat(extra.price);
          itemExtras.push(extra);
        }
      }

      const itemTotal = (itemPrice + extrasPrice) * item.quantity;
      subtotal += itemTotal;

      validatedItems.push({
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: itemPrice,
        extras: itemExtras,
        item_total: itemTotal
      });
    }

    subtotal = centavos(subtotal);

    // La fila del cupón queda bloqueada hasta el COMMIT: dos pedidos a la vez no pueden gastarlo dos veces
    let discount = 0;
    let envioGratis = false;
    if (couponId) {
      const couponResult = await client.query('SELECT * FROM coupons WHERE id = $1 FOR UPDATE', [couponId]);
      ({ descuento: discount, envioGratis } = await calcularDescuento(client, couponResult.rows[0], userId, subtotal));
    }

    // Calcular totales
    const { envio: deliveryFee, iva: tax, total } = calcularTotales(subtotal, discount, envioGratis);

    // Crear la orden (con campos de cupón)
    const orderResult = await client.query(
      `INSERT INTO orders
       (user_id, status, subtotal, delivery_fee, tax, total, payment_method, special_instructions,
        street, city, postal_code, reference, coupon_id, discount_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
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
        discount
      ]
    );

    const order = orderResult.rows[0];

    // Insertar items de la orden
    for (const item of validatedItems) {
    // Obtener el nombre del producto
    const productInfo = await client.query(
      'SELECT name FROM products WHERE id = $1',
      [item.product_id]
    );

      const orderItemResult = await client.query(
        `INSERT INTO order_items 
        (order_id, product_id, product_name, quantity, unit_price, subtotal)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id`,
        [order.id, item.product_id, productInfo.rows[0].name, item.quantity, item.unit_price, centavos(item.item_total)]
      );

      const orderItemId = orderItemResult.rows[0].id;

      // Insertar extras del item
      if (item.extras.length > 0) {
        for (const extra of item.extras) {
          await client.query(
            `INSERT INTO order_item_extras (order_item_id, extra_id, name, price)
            VALUES ($1, $2, $3, $4)`,
            [orderItemId, extra.id, extra.name, extra.price]
          );
        }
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

    res.status(201).json({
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

  } catch (error) {
    await client.query('ROLLBACK');
    if (error instanceof CuponInvalido) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Error al crear orden:', error.message);
    res.status(500).json({ error: 'Error al crear orden' });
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
        o.confirmed_at, o.preparing_at, o.ready_at, o.picked_up_at, o.delivered_at,
        u_delivery.name as delivery_person_name,
        u_delivery.phone as delivery_person_phone
      FROM orders o
      LEFT JOIN users u_delivery ON o.delivery_person_id = u_delivery.id
      WHERE o.user_id = $1
    `;

    const values = [userId];

    if (status) {
      query += ' AND o.status = $2';
      values.push(status);
    }

    query += ' ORDER BY o.created_at DESC';

    const result = await pool.query(query, values);

    res.json({
      orders: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('❌ Error al obtener órdenes:', error.message);
    res.status(500).json({ error: 'Error al obtener órdenes' });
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
    const query = userRole === 'admin'
      ? `SELECT
          o.*,
          u_customer.name as user_name,
          u_customer.email as user_email,
          u_customer.phone as user_phone,
          u_delivery.name as delivery_person_name,
          u_delivery.phone as delivery_person_phone,
          u_delivery.email as delivery_person_email
         FROM orders o
         LEFT JOIN users u_customer ON o.user_id = u_customer.id
         LEFT JOIN users u_delivery ON o.delivery_person_id = u_delivery.id
         WHERE o.id = $1`
      : `SELECT
          o.*,
          u_customer.name as user_name,
          u_customer.email as user_email,
          u_customer.phone as user_phone,
          u_delivery.name as delivery_person_name,
          u_delivery.phone as delivery_person_phone,
          u_delivery.email as delivery_person_email
         FROM orders o
         LEFT JOIN users u_customer ON o.user_id = u_customer.id
         LEFT JOIN users u_delivery ON o.delivery_person_id = u_delivery.id
         WHERE o.id = $1 AND o.user_id = $2`;

    const params = userRole === 'admin' ? [id] : [id, userId];

    // Log de auditoría para admins
    if (userRole === 'admin') {
      console.log(`[AUDIT] Admin ${userId} accediendo al pedido ${id}`);
    }

    const orderResult = await pool.query(query, params);

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Orden no encontrada' });
    }

    const order = sinTokenDePago(orderResult.rows[0]);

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
    console.error('Error al obtener orden:', error.message);
    res.status(500).json({ error: 'Error al obtener orden' });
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
    console.error('Error al obtener estadísticas del usuario:', error.message);
    res.status(500).json({ error: 'Error al obtener estadísticas' });
  }
};

// ============================================
// PRECIOS QUE NO DEPENDEN DEL PRODUCTO
// ============================================
const getPricing = (req, res) => res.json({ tax_rate: IVA, delivery_fee: ENVIO });

// ============================================
// COMPROBANTE DE TRANSFERENCIA
// ============================================
// Subirlo no confirma nada: solo lo hace un administrador, en adminController.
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

// ============================================
// AVISO DE TARJETA APROBADA
// ============================================
// Lo llama payment-service con la sesión del cliente. No cambia nada: solo avisa, una vez,
// de un pago que ya consta en la base.
const notifyCardPayment = async (req, res) => {
  try {
    const { rows: [order] } = await pool.query(
      `SELECT * FROM orders o WHERE id = $1 AND user_id = $2 AND payment_method = 'card' AND payment_status = 'completed' AND status = 'confirmed'
         AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.related_order_id = o.id AND n.type = 'status_changed')`,
      [req.params.id, req.user.userId]
    );
    if (order) await avisar(order, 'confirmed');
    res.json({ success: true });
  } catch (error) {
    responderError(res, error, 'Error al avisar del pago');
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
  getReceipt,
  notifyCardPayment
};