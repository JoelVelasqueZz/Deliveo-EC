import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import notificationService from '../api/notificaciones';

const CAMBIO = 'notifications-changed'; // mantiene iguales la campana y la página

// Notificaciones del usuario: las usan la campana y la página "Ver todas"
export const useNotificaciones = (limit = 10) => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const refresh = useCallback(async () => {
    try {
      const data = await notificationService.getNotifications(limit);
      // Los avisos anteriores a este diseño empiezan con un emoji
      setNotifications((data.notifications || []).map((n) => ({ ...n, title: n.title.replace(/^[^\p{L}\p{N}¡¿]+/u, '') })));
      setUnreadCount(data.unread_count || 0);
      setError('');
    } catch (err) {
      console.error('Error cargando notificaciones:', err?.message);
      setError('No se pudieron cargar las notificaciones');
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 30000);
    window.addEventListener(CAMBIO, refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener(CAMBIO, refresh);
    };
  }, [refresh]);

  const change = async (action, message) => {
    try {
      await action();
      window.dispatchEvent(new Event(CAMBIO));
    } catch (err) {
      console.error(message, err?.message);
      setError(message);
    }
  };

  const open = async (notification) => {
    if (!notification.is_read) {
      await change(() => notificationService.markAsRead(notification.id), 'No se pudo marcar como leída');
    }
    if (notification.action_url) navigate(notification.action_url);
    else if (notification.related_order_id) navigate(`/orders/${notification.related_order_id}`);
  };

  const markAllAsRead = () => change(() => notificationService.markAllAsRead(), 'No se pudieron marcar como leídas');
  const remove = (id) => change(() => notificationService.deleteNotification(id), 'No se pudo eliminar la notificación');

  return { notifications, unreadCount, loading, error, open, markAllAsRead, remove };
};

export const getTimeAgo = (dateString) => {
  const seconds = Math.floor((Date.now() - new Date(dateString)) / 1000);
  if (seconds < 60) return 'Hace un momento';
  if (seconds < 3600) return `Hace ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `Hace ${Math.floor(seconds / 3600)} h`;
  const days = Math.floor(seconds / 86400);
  return `Hace ${days} ${days === 1 ? 'día' : 'días'}`;
};
