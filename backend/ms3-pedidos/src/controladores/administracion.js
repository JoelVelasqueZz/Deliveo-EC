const pool = require('../configuracion/base-de-datos');
const { cambiarEstado, CambioInvalido, responderError, revisarCambioDeAdmin, datosDePago } = require('../servicios/estados');
const { guardarEvento } = require('../servicios/eventos');
const { conPersonas } = require('../servicios/usuarios');
const { pedir, responderFallo } = require('../servicios/interno');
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
      "SELECT COUNT(*) as total FROM orders WHERE status = 'pending'"
    );
    const pendingOrders = parseInt(pendingOrdersResult.rows[0].total);

    // 3. Ingresos totales (pedidos confirmados, en proceso y entregados)
    const totalRevenueResult = await pool.query(
      `SELECT COALESCE(SUM(total), 0) as revenue
       FROM orders
       WHERE status IN ('confirmed', 'preparing', 'ready', 'delivering', 'delivered')`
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

    const stats = {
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
    const { status, search, dateFrom, dateTo, limit = 50, offset = 0 } = req.query;

    // Query principal
    let query = `
      SELECT
        o.id, o.user_id, o.status, o.subtotal, o.delivery_fee, o.tax, o.total,
        o.payment_method, o.payment_status, o.created_at, o.street, o.city, o.postal_code, o.reference,
        o.confirmed_at, o.preparing_at, o.ready_at, o.picked_up_at, o.delivered_at,
        o.delivery_person_id,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as item_count
      FROM orders o
      WHERE 1=1
    `;

    let filtros = '';
    const values = [];
    const filtrar = (condicion, valor) => {
      values.push(valor);
      filtros += ` AND ${condicion.replaceAll('?', `$${values.length}`)}`;
    };

    if (status) filtrar('o.status = ?', status);

    // Búsqueda por número de pedido, nombre o correo del cliente
    if (search && search.trim()) {
      const buscado = search.trim().replace(/^#/, '').toLowerCase();
      const { ids: clientes } = await pedir('auth', '/usuarios/buscar', { metodo: 'POST', cuerpo: { texto: buscado } });
      values.push(clientes);
      filtrar(`(o.id::text ILIKE ? OR o.user_id = ANY($${values.length}::uuid[]))`, `%${buscado}%`);
    }

    if (dateFrom) filtrar('o.created_at >= ?::date', dateFrom);
    if (dateTo) filtrar('o.created_at < ?::date + 1', dateTo);

    const countResult = await pool.query(`SELECT COUNT(*) as total FROM orders o WHERE 1=1${filtros}`, values);

    query += `${filtros} ORDER BY o.created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    values.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(query, values);

    // Agregar los nombres del cliente y del repartidor
    const orders = await conPersonas(result.rows, {
      user_id: { user_name: 'name', user_email: 'email' },
      delivery_person_id: { delivery_person_name: 'name', delivery_person_phone: 'phone' }
    });
    const ordersWithUserInfo = orders.map((order) => ({
      ...order,
      user_name: order.user_name ?? 'Usuario desconocido',
      user_email: order.user_email ?? 'N/A',
      item_count: parseInt(order.item_count)
    }));

    res.json({
      success: true,
      orders: ordersWithUserInfo,
      pagination: {
        total: parseInt(countResult.rows[0].total),
        limit: parseInt(limit),
        offset: parseInt(offset)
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
  const { status, notes } = req.body;

  if (['delivering', 'delivered'].includes(status)) {
    return res.status(400).json({
      error: 'Solo los repartidores pueden marcar pedidos como "en camino" o "entregados". Márcalo como "Listo para Recoger"'
    });
  }
  if (!['confirmed', 'preparing', 'ready', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Estado inválido' });
  }

  try {
    const order = await cambiarEstado(req.params.id, status, {
      revisar: revisarCambioDeAdmin(status),
      por: req.user.userId,
      notas: typeof notes === 'string' && notes.trim() ? notes.slice(0, 1000) : 'Cambio manual por administrador'
    });
    res.json({ message: 'Estado actualizado exitosamente', order });
  } catch (error) {
    responderError(res, error, 'Error al actualizar estado');
  }
};

// ============================================
// CONFIRMAR EL PAGO DE UNA TRANSFERENCIA
// ============================================
// Es la única forma de que una transferencia quede pagada, y exige que haya comprobante.
const confirmTransferPayment = async (req, res) => {
  try {
    const order = await cambiarEstado(req.params.id, 'confirmed', {
      revisar: (o) => {
        if (o.payment_method !== 'transfer') throw new CambioInvalido(400, 'Este pedido no se paga por transferencia');
        if (o.status !== 'pending' || o.pagado) throw new CambioInvalido(400, 'Este pedido ya no espera un pago');
        if (!comprobantes.existe(o.id)) throw new CambioInvalido(400, 'El cliente todavía no ha subido el comprobante');
      },
      antes: async (client, o) => {
        await client.query("UPDATE orders SET payment_status = 'completed', payment_confirmed_at = NOW() WHERE id = $1", [o.id]);
        await guardarEvento(client, o.id, 'transferencia_confirmada', { ...datosDePago(o), confirmado_por: req.user.userId });
      },
      por: req.user.userId,
      notas: 'Transferencia confirmada con el comprobante'
    });
    res.json({ message: 'Pago confirmado', order });
  } catch (error) {
    responderError(res, error, 'Error al confirmar el pago');
  }
};

module.exports = {
  getDashboardStats,
  getAllOrders,
  updateOrderStatusAdmin,
  confirmTransferPayment
};
