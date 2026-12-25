const pool = require('../configuracion/base-de-datos');
const { CambioInvalido, responderError, datosDePago, aprobarPago } = require('../servicios/estados');
const { avanzarComoSoporte } = require('../servicios/atencion');
const { guardarEvento, enviarPendientes } = require('../servicios/eventos');
const { anotarCambio } = require('../servicios/eventos-vivo');
const { notificar } = require('../servicios/avisos');
const { enviarDevolucion } = require('../servicios/correos-pedido');
const { paraAdmin } = require('../servicios/vistas');
const { conPersonas } = require('../servicios/usuarios');
const { pedir, responderFallo, esUuid, enteroEntre } = require('../servicios/interno');
const { esFecha } = require('../servicios/fechas');
const comprobantes = require('../servicios/comprobantes');

// ============================================
// OBTENER ESTADÍSTICAS DEL DASHBOARD
// ============================================
const getDashboardStats = async (req, res) => {
  try {

    // 1. Total de pedidos
    const totalOrdersResult = await pool.query(
      'SELECT COUNT(*) as total FROM orders'
    );
    const totalOrders = parseInt(totalOrdersResult.rows[0].total);

    // 2. Pedidos pendientes
    const pendingOrdersResult = await pool.query(
      "SELECT COUNT(*) as total FROM orders WHERE status IN ('pending', 'placed')"
    );
    const pendingOrders = parseInt(pendingOrdersResult.rows[0].total);

    // 3. Ingresos totales (pedidos confirmados, en proceso y entregados)
    const totalRevenueResult = await pool.query(
      `SELECT COALESCE(SUM(total), 0) as revenue
       FROM orders
       WHERE status NOT IN ('pending', 'cancelled')`
    );
    const totalRevenue = parseFloat(totalRevenueResult.rows[0].revenue);

    // 4. Total de usuarios
    const { total: totalUsers } = await pedir('auth', '/usuarios/total');

    // 5. Pedidos recientes (últimos 5)
    const recentOrdersResult = await pool.query(
      `SELECT id, user_id, status, total, created_at
       FROM orders
       ORDER BY created_at DESC
       LIMIT 5`
    );

    // 6. Distribución de estados de pedidos
    const statusDistributionResult = await pool.query(
      `SELECT status, COUNT(*) as count
       FROM orders
       GROUP BY status
       ORDER BY count DESC`
    );

    // 7. Comisión de la plataforma por lo entregado, y lo que espera al administrador
    const { rows: [platform] } = await pool.query(
      `SELECT COALESCE(SUM(commission_amount), 0) AS commission, COALESCE(SUM(platform_net), 0) AS net FROM orders WHERE status = 'delivered'`
    );
    const { rows: [todo] } = await pool.query(
      `SELECT (SELECT COUNT(*)::int FROM orders WHERE payment_status IN ('refund_pending', 'refund_review')) AS refunds,
              (SELECT COUNT(*)::int FROM order_issues WHERE status = 'open') AS issues,
              (SELECT COUNT(*)::int FROM settlements WHERE status = 'pending') AS settlements`
    );

    const stats = {
      platform,
      todo,
      totalOrders,
      pendingOrders,
      totalRevenue: parseFloat(totalRevenue.toFixed(2)),
      totalUsers,
      recentOrders: recentOrdersResult.rows,
      statusDistribution: statusDistributionResult.rows
    };

    res.json({
      success: true,
      stats
    });

  } catch (error) {
    responderFallo(res, error, 'Error al obtener estadísticas del dashboard');
  }
};

// ============================================
// OBTENER TODOS LOS PEDIDOS (ADMIN)
// ============================================
const getAllOrders = async (req, res) => {
  try {
    const { status, search, dateFrom, dateTo, restaurant_id: restaurantId, refunds } = req.query;
    const limit = enteroEntre(req.query.limit, 1, 200, 50);
    const offset = enteroEntre(req.query.offset, 0, 10000000, 0);
    if ([dateFrom, dateTo].some((f) => f && !esFecha(f))) return res.status(400).json({ error: 'La fecha no es válida' });

    let filtros = '';
    const values = [];
    const filtrar = (condicion, valor) => {
      values.push(valor);
      filtros += ` AND ${condicion.replaceAll('?', `$${values.length}`)}`;
    };

    if (status) filtrar('o.status = ?', status);
    if (restaurantId) {
      if (!esUuid(restaurantId)) return res.status(400).json({ error: 'Restaurante inválido' });
      filtrar('o.restaurant_id = ?', restaurantId);
    }
    if (refunds === 'true') filtros += " AND o.payment_status IN ('refund_pending', 'refund_review')";

    // Búsqueda por número de pedido, nombre o correo del cliente
    if (typeof search === 'string' && search.trim()) {
      const buscado = search.trim().replace(/^#/, '').toLowerCase();
      const { ids: clientes } = await pedir('auth', '/usuarios/buscar', { metodo: 'POST', cuerpo: { texto: buscado } });
      values.push(clientes);
      filtrar(`(strpos(o.id::text, ?) > 0 OR o.user_id = ANY($${values.length}::uuid[]))`, buscado);
    }

    if (dateFrom) filtrar('o.created_at >= ?::date', dateFrom);
    if (dateTo) filtrar('o.created_at < ?::date + 1', dateTo);

    const countResult = await pool.query(`SELECT COUNT(*) as total FROM orders o WHERE 1=1${filtros}`, values);

    values.push(limit, offset);
    const { rows } = await pool.query(
      `SELECT o.*, (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id)::int AS item_count
       FROM orders o WHERE 1=1${filtros} ORDER BY o.created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`, values);

    // Agregar los nombres del cliente y del repartidor
    const orders = await conPersonas(rows, {
      user_id: { user_name: 'name', user_email: 'email' },
      delivery_person_id: { delivery_person_name: 'name', delivery_person_phone: 'phone' }
    });

    res.json({
      success: true,
      orders: orders.map((o) => ({
        ...paraAdmin(o),
        item_count: o.item_count,
        ...(o.payment_method === 'transfer' && o.status === 'pending' && { has_receipt: comprobantes.existe(o.id) }),
        user_name: o.user_name ?? 'Usuario desconocido',
        user_email: o.user_email ?? 'N/A',
        delivery_person_name: o.delivery_person_name,
        delivery_person_phone: o.delivery_person_phone
      })),
      pagination: {
        total: parseInt(countResult.rows[0].total),
        limit,
        offset
      }
    });

  } catch (error) {
    responderFallo(res, error, 'Error al obtener pedidos');
  }
};

// ============================================
// ACTUALIZAR ESTADO DE PEDIDO (ADMIN)
// ============================================
const updateOrderStatusAdmin = async (req, res) => {
  try {
    const order = await avanzarComoSoporte(req.params.id, req.body, req.user.userId);
    res.json({ message: 'Estado actualizado exitosamente', order });
  } catch (error) {
    responderError(res, error, 'Error al actualizar estado');
  }
};

// ============================================
// CONFIRMAR EL PAGO DE UNA TRANSFERENCIA
// ============================================
// Es la única forma de que una transferencia quede pagada, y exige que haya comprobante.
// Si el restaurante ya no puede atender el pedido, se cancela y queda como devolución pendiente.
const confirmTransferPayment = async (req, res) => {
  const { userId } = req.user;
  try {
    if (!esUuid(req.params.id)) throw new CambioInvalido(404, 'Pedido no encontrado');
    const order = await aprobarPago(req.params.id, {
      revisar: (o) => {
        if (o.payment_method !== 'transfer') throw new CambioInvalido(400, 'Este pedido no se paga por transferencia');
        if (o.status !== 'pending' || o.pagado) throw new CambioInvalido(400, 'Este pedido ya no espera un pago');
        if (!comprobantes.existe(o.id)) throw new CambioInvalido(400, 'El cliente todavía no ha subido el comprobante');
      },
      alPagar: (client, o) => guardarEvento(client, o.id, 'transferencia_confirmada', { ...datosDePago(o), confirmado_por: userId }),
      por: userId,
      notas: 'Transferencia confirmada con el comprobante'
    });
    res.json({
      message: order.status === 'cancelled' ? `El pago se aprobó, pero el pedido se canceló: hay que devolver el dinero. ${order.cancel_reason}` : 'Pago confirmado',
      order: paraAdmin(order)
    });
  } catch (error) {
    responderError(res, error, 'Error al confirmar el pago');
  }
};

// ============================================
// CERRAR UNA DEVOLUCIÓN DE TRANSFERENCIA
// ============================================
// result: 'returned' si ya se devolvió el dinero, 'not_received' si el comprobante no correspondía a ningún pago
const resolveRefund = async (req, res) => {
  const { result } = req.body;
  const { userId } = req.user;
  const client = await pool.connect();
  try {
    if (!['returned', 'not_received'].includes(result)) throw new CambioInvalido(400, 'Indica si se devolvió el dinero o si nunca llegó');
    await client.query('BEGIN');
    const { rows: [order] } = esUuid(req.params.id) ? await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]) : { rows: [] };
    if (!order) throw new CambioInvalido(404, 'Pedido no encontrado');
    if (!['refund_pending', 'refund_review'].includes(order.payment_status)) throw new CambioInvalido(400, 'Este pedido no tiene una devolución pendiente');
    if (order.payment_status === 'refund_pending' && result === 'not_received') throw new CambioInvalido(400, 'Este pago ya se había aprobado: solo queda devolverlo');

    const estado = result === 'returned' ? 'refunded' : 'not_received';
    const { rows: [cerrado] } = await client.query('UPDATE orders SET payment_status = $1 WHERE id = $2 RETURNING *', [estado, order.id]);
    if (result === 'returned') {
      // Si nunca se aprobó, en pagos no consta que el dinero entrara
      if (order.payment_status === 'refund_review') {
        await guardarEvento(client, order.id, 'transferencia_confirmada', { ...datosDePago(order), confirmado_por: userId });
      }
      await guardarEvento(client, order.id, 'reembolso', { estado });
    }
    await anotarCambio(client, cerrado, { tipo: 'refund' });
    await client.query('COMMIT');
    await enviarPendientes(order.id);
    await notificar(order.user_id, 'refund', '↩️ Devolución', result === 'returned'
      ? 'te devolvimos la transferencia' : 'revisamos el comprobante y la transferencia no llegó, así que no hay nada que devolver', order);
    enviarDevolucion(order, result === 'returned'); // sale por su cuenta: la respuesta no espera a Gmail
    res.json({ message: result === 'returned' ? 'Devolución registrada' : 'Registrado: el dinero no llegó', order: paraAdmin(cerrado) });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    responderError(res, error, 'Error al registrar la devolución');
  } finally {
    client.release();
  }
};

module.exports = {
  getDashboardStats,
  getAllOrders,
  updateOrderStatusAdmin,
  confirmTransferPayment,
  resolveRefund
};
