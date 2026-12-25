import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import notificationService from '../api/notificaciones';
import { escuchar } from '../api/en-vivo';

const CAMBIO = 'notifications-changed'; // mantiene iguales la campana y la página

/**
 * Notificaciones del usuario: las usan la campana y la página "Ver todas". Llegan en vivo.
 * @param alLlegar recibe las que aparecen mientras se mira. Las que ya estaban al entrar no cuentan
 */
export const useNotificaciones = (limit = 10, alLlegar) => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const ultima = useRef(null); // la fecha de la más nueva que ya se conoce
  const avisar = useRef(alLlegar);
  avisar.current = alLlegar;

  const refresh = useCallback(async () => {
    try {
      const data = await notificationService.getNotifications(limit);
      // Los avisos anteriores a este diseño empiezan con un emoji
      const lista = (data.notifications || []).map((n) => ({ ...n, title: n.title.replace(/^[^\p{L}\p{N}¡¿]+/u, '') }));
      const nuevas = ultima.current === null ? [] : lista.filter((n) => !n.is_read && new Date(n.created_at) > ultima.current);
      ultima.current = Math.max(ultima.current ?? 0, ...lista.map((n) => new Date(n.created_at)));
      setNotifications(lista);
      if (nuevas.length > 0) avisar.current?.(nuevas);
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
    let espera = null;
    const dejar = escuchar((evento) => {
      if (evento && evento.type !== 'notice') return;
      clearTimeout(espera); // varias seguidas son una sola petición
      espera = setTimeout(refresh, 150);
    });
    const interval = setInterval(refresh, 60000); // por si la conexión en vivo falla
    window.addEventListener(CAMBIO, refresh);
    return () => {
      dejar();
      clearTimeout(espera);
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
