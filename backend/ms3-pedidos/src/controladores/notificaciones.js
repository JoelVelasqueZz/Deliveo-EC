const pool = require('../configuracion/base-de-datos');
const { enteroEntre } = require('../servicios/interno');

// Obtener notificaciones del usuario
const getUserNotifications = async (req, res) => {
  try {
    // CRÍTICO: El token puede tener 'userId' o 'id'
    const user_id = req.user.userId;

    const { unread_only = false } = req.query;
    const limit = enteroEntre(req.query.limit, 1, 100, 10);
    const offset = enteroEntre(req.query.offset, 0, 10000000, 0);
    
    let query = `
      SELECT * FROM notifications 
      WHERE user_id = $1
    `;
    
    if (unread_only === 'true') {
      query += ` AND is_read = false`;
    }
    
    query += ` ORDER BY created_at DESC LIMIT $2 OFFSET $3`;
    
    const result = await pool.query(query, [user_id, limit, offset]);

    // Contar no leídas
    const unreadResult = await pool.query(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false',
      [user_id]
    );
    
    res.json({ 
      success: true, 
      notifications: result.rows,
      unread_count: parseInt(unreadResult.rows[0].count)
    });
  } catch (error) {
    console.error('❌ [Notifications] Error:', error.message);
    res.status(500).json({ error: 'Error al obtener notificaciones' });
  }
};

// Marcar notificación como leída
const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId; // ✅ CAMBIO 1

    // Primero verificar si la notificación existe
    const checkResult = await pool.query(
      'SELECT * FROM notifications WHERE id = $1',
      [id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Notificación no encontrada' });
    }
    
    const notif = checkResult.rows[0];
    
    if (notif.user_id !== user_id) {
      return res.status(404).json({ error: 'Notificación no encontrada' });
    }
    
    // Actualizar
    const result = await pool.query(
      `UPDATE notifications 
       SET is_read = true 
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [id, user_id]
    );

    res.json({ success: true, notification: result.rows[0] });
  } catch (error) {
    console.error('[markAsRead] Error:', error.message);
    res.status(500).json({ error: 'Error al marcar notificación' });
  }
};

// Marcar todas como leídas
const markAllAsRead = async (req, res) => {
  try {
    // CRÍTICO: Usar userId en lugar de id
    const user_id = req.user.userId;

    await pool.query(
      'UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false',
      [user_id]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Error:', error.message);
    res.status(500).json({ error: 'Error al marcar notificaciones' });
  }
};

// Eliminar notificación
const deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.userId;

    await pool.query(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2',
      [id, user_id]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Error:', error.message);
    res.status(500).json({ error: 'Error al eliminar notificación' });
  }
};

module.exports = {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification
};
