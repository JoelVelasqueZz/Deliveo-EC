const pool = require('../configuracion/base-de-datos');
const axios = require('axios');
const { pedir, responderFallo, enteroEntre, paginaDe, ServicioNoDisponible, RespuestaInterna } = require('../servicios/interno');

// google y has_password dicen cómo entra cada persona, sin enviar el identificador ni la contraseña
const COLUMNAS = `id, name, email, phone, role, is_active, created_at, last_login,
  (google_id IS NOT NULL) AS google, has_password`;

// Obliga a iniciar sesión de nuevo cuando cambian los permisos de una cuenta
const cerrarSesiones = (userId) => pool.query(
  'UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1 AND is_revoked = false',
  [userId]
);

// Sin su cuenta, el pedido que lleva se quedaría sin nadie que pueda entregarlo
const CON_ENTREGAS = 'Tiene una entrega en curso. Espera a que la termine, o cancela ese pedido desde Gestionar Pedidos';
const tieneEntregas = async ({ role }, id) => role === 'delivery'
  && (await pedir('orders', `/usuarios/${id}/entregas-en-curso`)).total > 0;

// ============================================
// OBTENER ESTADÍSTICAS GENERALES DE USUARIOS
// ============================================
const getUserStats = async (req, res) => {
  try {
    // Total de usuarios
    const totalResult = await pool.query('SELECT COUNT(*) as total FROM users');
    const totalUsers = parseInt(totalResult.rows[0].total);

    // Clientes activos
    const customersResult = await pool.query(
      "SELECT COUNT(*) as total FROM users WHERE role = 'customer' AND is_active = true"
    );
    const activeCustomers = parseInt(customersResult.rows[0].total);

    // Administradores
    const adminsResult = await pool.query(
      "SELECT COUNT(*) as total FROM users WHERE role = 'admin'"
    );
    const totalAdmins = parseInt(adminsResult.rows[0].total);

    // Nuevos usuarios (últimos 7 días)
    const newUsersResult = await pool.query(
      "SELECT COUNT(*) as total FROM users WHERE created_at >= NOW() - INTERVAL '7 days'"
    );
    const newUsers = parseInt(newUsersResult.rows[0].total);

    res.json({
      success: true,
      stats: {
        totalUsers,
        activeCustomers,
        totalAdmins,
        newUsers
      }
    });

  } catch (error) {
    console.error('Error al obtener estadísticas de usuarios:', error.message);
    res.status(500).json({ error: 'Error al obtener estadísticas' });
  }
};

// ============================================
// OBTENER TODOS LOS USUARIOS (con filtros y paginación)
// ============================================
const getAllUsers = async (req, res) => {
  try {
    const { role, status, search } = req.query;
    const page = paginaDe(req);
    const limit = enteroEntre(req.query.limit, 1, 100, 20);

    let query = `
      SELECT ${COLUMNAS}
      FROM users
      WHERE 1=1
    `;
    const values = [];
    let paramCount = 1;

    // Filtro por rol
    if (role && role !== 'all') {
      query += ` AND role = $${paramCount}`;
      values.push(role);
      paramCount++;
    }

    // Filtro por estado
    if (status === 'active') {
      query += ` AND is_active = true`;
    } else if (status === 'inactive') {
      query += ` AND is_active = false`;
    }

    // Búsqueda por nombre o email
    if (typeof search === 'string' && search.trim()) {
      query += ` AND (strpos(LOWER(name), $${paramCount}) > 0 OR strpos(LOWER(email), $${paramCount}) > 0)`;
      values.push(search.toLowerCase());
      paramCount++;
    }

    // Contar total
    const countQuery = query.replace(`SELECT ${COLUMNAS}`, 'SELECT COUNT(*) as total');
    const countResult = await pool.query(countQuery, values);
    const totalUsers = parseInt(countResult.rows[0].total);

    // Paginación
    const offset = (page - 1) * limit;
    query += ` ORDER BY created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    values.push(limit, offset);

    const result = await pool.query(query, values);

    res.json({
      success: true,
      users: result.rows,
      pagination: {
        total: totalUsers,
        page,
        limit,
        totalPages: Math.ceil(totalUsers / limit)
      }
    });

  } catch (error) {
    console.error('Error al obtener usuarios:', error.message);
    res.status(500).json({ error: 'Error al obtener usuarios' });
  }
};

// ============================================
// OBTENER USUARIO POR ID (con estadísticas)
// ============================================
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    // Obtener información del usuario
    const userResult = await pool.query(
      `SELECT ${COLUMNAS} FROM users WHERE id = $1`,
      [id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const user = userResult.rows[0];

    // Si es cliente, obtener estadísticas de pedidos de ms3-pedidos
    let orderStats = null;
    if (user.role === 'customer') {
      try {
        const orderServiceUrl = process.env.ORDER_SERVICE_URL || 'http://localhost:3003';
        const statsResponse = await axios.get(`${orderServiceUrl}/api/orders/user/${id}/stats`, {
          headers: {
            Authorization: req.headers.authorization
          }
        });
        orderStats = statsResponse.data.stats || null;
      } catch (error) {
        console.warn('No se pudieron obtener estadísticas de pedidos:', error.message);
      }
    }

    res.json({
      success: true,
      user,
      orderStats
    });

  } catch (error) {
    console.error('Error al obtener usuario:', error.message);
    res.status(500).json({ error: 'Error al obtener usuario' });
  }
};

// ============================================
// CAMBIAR ROL DE USUARIO
// ============================================
const changeUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role, notes } = req.body;
    const adminId = req.user.userId;

    // Validar que el rol sea válido
    // El rol restaurante no se elige aquí: va siempre con un restaurante concreto
    if (role === 'restaurant') {
      return res.status(400).json({ error: 'La cuenta de un restaurante se crea desde Restaurantes' });
    }
    const validRoles = ['customer', 'delivery', 'admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: 'Rol inválido' });
    }

    // Prevenir que un admin se cambie su propio rol a customer
    if (id === adminId && role !== 'admin') {
      return res.status(403).json({
        error: 'No puedes cambiar tu propio rol de administrador'
      });
    }

    // Si está cambiando de admin a otro rol, verificar que no sea el último admin
    const userResult = await pool.query('SELECT role FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }
    if (userResult.rows[0].role === 'admin' && role !== 'admin') {
      const adminCountResult = await pool.query(
        "SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND is_active = true"
      );
      const adminCount = parseInt(adminCountResult.rows[0].count);

      if (adminCount <= 1) {
        return res.status(400).json({
          error: 'No puedes quitar el rol de admin al último administrador activo'
        });
      }
    }

    if (role !== 'delivery' && await tieneEntregas(userResult.rows[0], id)) return res.status(409).json({ error: CON_ENTREGAS });

    // Actualizar rol
    const result = await pool.query(
      'UPDATE users SET role = $1, restaurant_id = NULL WHERE id = $2 RETURNING id, name, email, role',
      [role, id]
    );

    if (userResult.rows[0].role !== role) await cerrarSesiones(id);

    // TODO: Registrar cambio en tabla de auditoría si existe
    console.log(`Admin ${adminId} cambió el rol de usuario ${id} a ${role}.`);

    res.json({
      success: true,
      message: 'Rol actualizado exitosamente',
      user: result.rows[0]
    });

  } catch (error) {
    responderFallo(res, error, 'Error al cambiar rol');
  }
};

// ============================================
// ACTIVAR/DESACTIVAR USUARIO
// ============================================
const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    const adminId = req.user.userId;

    if (typeof is_active !== 'boolean') {
      return res.status(400).json({ error: 'Estado inválido' });
    }

    // Prevenir que un admin se desactive a sí mismo
    if (id === adminId && is_active === false) {
      return res.status(403).json({
        error: 'No puedes desactivar tu propia cuenta'
      });
    }

    // Si está desactivando un admin, verificar que no sea el último
    const userResult = await pool.query('SELECT role, is_active FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }
    if (userResult.rows[0].role === 'admin' && is_active === false) {
      const adminCountResult = await pool.query(
        "SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND is_active = true"
      );
      const adminCount = parseInt(adminCountResult.rows[0].count);

      if (adminCount <= 1) {
        return res.status(400).json({
          error: 'No puedes desactivar al último administrador activo'
        });
      }
    }

    if (!is_active && await tieneEntregas(userResult.rows[0], id)) return res.status(409).json({ error: CON_ENTREGAS });

    // Actualizar estado
    const result = await pool.query(
      'UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, name, email, is_active',
      [is_active, id]
    );
    if (!is_active) await cerrarSesiones(id);

    res.json({
      success: true,
      message: `Usuario ${is_active ? 'activado' : 'desactivado'} exitosamente`,
      user: result.rows[0]
    });

  } catch (error) {
    responderFallo(res, error, 'Error al cambiar estado');
  }
};

// ============================================
// ELIMINAR USUARIO
// ============================================
// Sus datos están en varios servicios. Primero se desactiva, para que no pueda pedir nada mientras
// tanto; la cuenta es lo último que se borra, así que si algo falla se puede repetir.
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const adminId = req.user.userId;

    // Prevenir que un admin se elimine a sí mismo
    if (id === adminId) {
      return res.status(403).json({
        error: 'No puedes eliminar tu propia cuenta'
      });
    }

    // Verificar que no sea el último admin
    const userResult = await pool.query('SELECT role, is_active FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    if (userResult.rows[0].role === 'admin') {
      const adminCountResult = await pool.query(
        "SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND is_active = true"
      );
      const adminCount = parseInt(adminCountResult.rows[0].count);

      if (adminCount <= 1) {
        return res.status(400).json({
          error: 'No puedes eliminar al último administrador'
        });
      }
    }

    await pool.query('UPDATE users SET is_active = false WHERE id = $1', [id]);
    try {
      // ms3-pedidos se niega si hay pedidos en curso o historial que dependa de la cuenta
      await pedir('orders', `/usuarios/${id}`, { metodo: 'DELETE' });
    } catch (error) {
      if (error instanceof RespuestaInterna && error.estado === 409) {
        await pool.query('UPDATE users SET is_active = $1 WHERE id = $2', [userResult.rows[0].is_active, id]);
        return res.status(409).json({ error: error.message });
      }
      throw error;
    }
    await pedir('menu', `/usuarios/${id}`, { metodo: 'DELETE' });
    await pedir('payments', `/usuarios/${id}`, { metodo: 'DELETE' });
    await pool.query('DELETE FROM users WHERE id = $1', [id]);

    res.json({
      success: true,
      message: 'Usuario eliminado exitosamente'
    });

  } catch (error) {
    if (error instanceof ServicioNoDisponible) {
      console.error('Error al eliminar usuario:', error.message);
      return res.status(503).json({ error: 'No se pudo terminar de eliminar la cuenta. Quedó desactivada: vuelve a intentarlo en unos minutos' });
    }
    responderFallo(res, error, 'Error al eliminar usuario');
  }
};

// ============================================
// OBTENER ESTADÍSTICAS DE UN USUARIO
// ============================================
const getUserOrderStats = async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar que el usuario existe
    const userResult = await pool.query('SELECT role FROM users WHERE id = $1', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    // Obtener estadísticas de ms3-pedidos
    try {
      const orderServiceUrl = process.env.ORDER_SERVICE_URL || 'http://localhost:3003';
      const statsResponse = await axios.get(`${orderServiceUrl}/api/orders/user/${id}/stats`, {
        headers: {
          Authorization: req.headers.authorization
        }
      });

      res.json({
        success: true,
        stats: statsResponse.data.stats || {}
      });
    } catch (error) {
      console.error('Error al obtener estadísticas de pedidos:', error.message);
      res.json({
        success: true,
        stats: {
          totalOrders: 0,
          totalSpent: 0,
          averageOrder: 0,
          lastOrderDate: null
        }
      });
    }

  } catch (error) {
    console.error('Error al obtener estadísticas del usuario:', error.message);
    res.status(500).json({ error: 'Error al obtener estadísticas' });
  }
};

module.exports = {
  getUserStats,
  getAllUsers,
  getUserById,
  changeUserRole,
  toggleUserStatus,
  deleteUser,
  getUserOrderStats
};
