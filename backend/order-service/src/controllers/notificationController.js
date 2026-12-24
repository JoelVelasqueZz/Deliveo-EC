const pool = require('../config/database');

// Obtener notificaciones del usuario
const getUserNotifications = async (req, res) => {
  try {
    // CRÍTICO: El token puede tener 'userId' o 'id'
    const user_id = req.user.userId || req.user.id;

    const { limit = 10, offset = 0, unread_only = false } = req.query;
    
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
    const user_id = req.user.userId || req.user.id; // ✅ CAMBIO 1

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
    const user_id = req.user.userId || req.user.id;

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

// Crear notificación (función interna)
const createNotification = async (notificationData) => {
  try {

    const { user_id, type, title, message, related_order_id, action_url } = notificationData;

    if (!user_id) {
      console.error('❌ [createNotification] user_id es requerido');
      return null;
    }

    const result = await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, related_order_id, action_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [user_id, type, title, message, related_order_id, action_url]
    );

    return result.rows[0];
  } catch (error) {
    console.error('❌ [createNotification] Error completo:', error.message);
    return null;
  }
};

// Eliminar notificación
const deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;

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
  createNotification,
  deleteNotification
};
