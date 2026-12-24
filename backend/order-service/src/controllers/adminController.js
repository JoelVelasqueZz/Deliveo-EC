const pool = require('../config/database');
const axios = require('axios');
const { cambiarEstado, CambioInvalido, responderError, revisarCambioDeAdmin } = require('../servicios/estados');
const comprobantes = require('../servicios/comprobantes');

// auth-service pide sesión de administrador: se reenvía la de quien hace la petición
const conSesion = (req) => ({ headers: { Authorization: req.headers.authorization }, timeout: 10000 });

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

    // 4. Total de usuarios (consultar al auth service)
    let totalUsers = 0;
    try {
      const authServiceUrl = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
      const usersResponse = await axios.get(`${authServiceUrl}/api/auth/admin/users-count`, conSesion(req));
      totalUsers = usersResponse.data.count;
    } catch (error) {
      console.warn('⚠️  No se pudo obtener el total de usuarios:', error.message);
      // Si falla, intentar contar desde la BD local si existe la tabla users
      try {
        const usersResult = await pool.query('SELECT COUNT(*) as total FROM users');
        totalUsers = parseInt(usersResult.rows[0].total);
      } catch (e) {
        console.warn('⚠️  Tabla users no disponible en este servicio');
      }
    }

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
    console.error('❌ Error al obtener estadísticas:', error.message);
    res.status(500).json({
      error: 'Error al obtener estadísticas del dashboard'
    });
  }
};

// ============================================
// OBTENER TODOS LOS PEDIDOS (ADMIN)
// ============================================
const getAllOrders = async (req, res) => {
  try {
    const { status, search, dateFrom, dateTo, limit = 50, offset = 0 } = req.query;

    // Obtener información del usuario desde el auth service
    const authServiceUrl = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
    let usersMap = {};

    try {
      const usersResponse = await axios.get(`${authServiceUrl}/api/auth/admin/users`, conSesion(req));
      // Crear un mapa de userId -> user data
      if (usersResponse.data.users) {
        usersResponse.data.users.forEach(user => {
          usersMap[user.id] = {
            name: user.name,
            email: user.email
          };
        });
      }
    } catch (error) {
      console.warn('⚠️  No se pudo obtener información de usuarios:', error.message);
    }

    // Query principal
    let query = `
      SELECT
        o.id, o.user_id, o.status, o.subtotal, o.delivery_fee, o.tax, o.total,
        o.payment_method, o.created_at, o.street, o.city, o.postal_code, o.reference,
        o.confirmed_at, o.preparing_at, o.ready_at, o.picked_up_at, o.delivered_at,
        o.delivery_person_id,
        u_delivery.name as delivery_person_name,
        u_delivery.phone as delivery_person_phone,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as item_count
      FROM orders o
      LEFT JOIN users u_delivery ON o.delivery_person_id = u_delivery.id
      WHERE 1=1
    `;

    const values = [];
    let paramCount = 1;

    // Filtro por estado
    if (status) {
      query += ` AND o.status = $${paramCount}`;
      values.push(status);
      paramCount++;
    }

    // Filtro por búsqueda (ID de orden)
    if (search) {
      query += ` AND (o.id::text ILIKE $${paramCount} OR o.user_id::text ILIKE $${paramCount})`;
      values.push(`%${search}%`);
      paramCount++;
    }

    // Filtro por fecha desde
    if (dateFrom) {
      query += ` AND o.created_at >= $${paramCount}`;
      values.push(dateFrom);
      paramCount++;
    }

    // Filtro por fecha hasta
    if (dateTo) {
      query += ` AND o.created_at <= $${paramCount}`;
      values.push(dateTo + ' 23:59:59');
      paramCount++;
    }

    query += ` ORDER BY o.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    values.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(query, values);

    // Agregar información de usuario a cada orden
    const ordersWithUserInfo = result.rows.map(order => {
      const userInfo = usersMap[order.user_id] || { name: 'Usuario desconocido', email: 'N/A' };
      return {
        ...order,
        user_name: userInfo.name,
        user_email: userInfo.email,
        item_count: parseInt(order.item_count)
      };
    });

    // Contar total de pedidos para paginación
    let countQuery = 'SELECT COUNT(*) as total FROM orders WHERE 1=1';
    const countValues = [];
    let countParamCount = 1;

    if (status) {
      countQuery += ` AND status = $${countParamCount}`;
      countValues.push(status);
      countParamCount++;
    }

    if (search) {
      countQuery += ` AND (id::text ILIKE $${countParamCount} OR user_id::text ILIKE $${countParamCount})`;
      countValues.push(`%${search}%`);
      countParamCount++;
    }

    if (dateFrom) {
      countQuery += ` AND created_at >= $${countParamCount}`;
      countValues.push(dateFrom);
      countParamCount++;
    }

    if (dateTo) {
      countQuery += ` AND created_at <= $${countParamCount}`;
      countValues.push(dateTo + ' 23:59:59');
    }

    const countResult = await pool.query(countQuery, countValues);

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
    console.error('❌ Error al obtener todos los pedidos:', error.message);
    res.status(500).json({ error: 'Error al obtener pedidos' });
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
        await client.query(
          `INSERT INTO payments (order_id, amount, status, payment_method, transaction_id, payment_data)
           VALUES ($1, $2, 'completed', 'transfer', $3, $4)`,
          [o.id, o.total, `TRANSFER-${o.id}`, JSON.stringify({ confirmado_por: req.user.userId })]
        );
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
