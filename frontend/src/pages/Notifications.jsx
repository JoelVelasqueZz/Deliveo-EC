import { useNotifications, getTimeAgo } from '../hooks/useNotifications';
import '../components/Notifications/NotificationBell.css';

function Notifications() {
  const { notifications, unreadCount, loading, error, open, markAllAsRead, remove } = useNotifications(100);

  return (
    <div className="container container-4xl" style={{ padding: '2rem 1rem', minHeight: '80vh' }}>
      <div className="notification-header">
        <h1 className="heading-1">🔔 Notificaciones</h1>
        {unreadCount > 0 && (
          <button onClick={markAllAsRead} className="mark-all-read-btn">
            Marcar todas como leídas
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-error">
          <span>⚠️</span>
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <p className="no-notifications">Cargando notificaciones...</p>
      ) : notifications.length === 0 ? (
        <div className="no-notifications">
          <span className="no-notif-icon">🔕</span>
          <p>No tienes notificaciones</p>
        </div>
      ) : (
        <div className="card">
          {notifications.map((notif) => (
            <div
              key={notif.id}
              className={`notification-item ${!notif.is_read ? 'unread' : ''}`}
              onClick={() => open(notif)}
            >
              <div className="notif-content">
                <h4>{notif.title}</h4>
                <p>{notif.message}</p>
                <span className="notif-time">{getTimeAgo(notif.created_at)}</span>
              </div>
              {!notif.is_read && <span className="unread-dot"></span>}
              <button
                className="mark-all-read-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  remove(notif.id);
                }}
              >
                Eliminar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Notifications;
