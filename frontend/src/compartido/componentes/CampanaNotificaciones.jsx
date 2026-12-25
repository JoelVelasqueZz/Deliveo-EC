import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useNotificaciones, getTimeAgo } from '../hooks/useNotificaciones';
import { mostrarNuevas } from '../utilidades/avisos-nuevos';
import Icono from './Icono';

const CampanaNotificaciones = () => {
  const { notifications, unreadCount, open, markAllAsRead } = useNotificaciones(10, (nuevas) => mostrarNuevas(nuevas, open));
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const fuera = (e) => {
      if (e.type === 'keydown' ? e.key !== 'Escape' : dropdownRef.current?.contains(e.target)) return;
      if (e.type === 'keydown' && dropdownRef.current?.contains(document.activeElement)) dropdownRef.current.querySelector('button').focus();
      setIsOpen(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', fuera);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', fuera); };
  }, []);

  const handleNotificationClick = (notification) => {
    setIsOpen(false);
    open(notification);
  };

  return (
    <div className="campana" ref={dropdownRef}>
      <button type="button" className="btn-icon con-cuenta" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} aria-label={unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : 'Notificaciones'}>
        <Icono nombre="campana" />
        {unreadCount > 0 && <b>{unreadCount > 9 ? '9+' : unreadCount}</b>}
      </button>

      {isOpen && (
        <div className="campana-lista">
          <div className="campana-cabeza">
            <h2>Notificaciones</h2>
            {unreadCount > 0 && <button type="button" onClick={markAllAsRead} className="link-button">Marcar todas como leídas</button>}
          </div>
          {notifications.length === 0 ? <p className="campana-vacia">No tienes notificaciones</p> : (
            <ul>
              {notifications.map((notif) => (
                <li key={notif.id}>
                  <button type="button" className={`avisito ${notif.is_read ? '' : 'sin-leer'}`} onClick={() => handleNotificationClick(notif)}>
                    <strong>{notif.title}</strong>
                    <span>{notif.message}</span>
                    <small>{getTimeAgo(notif.created_at)}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {notifications.length > 0 && <Link to="/notifications" className="campana-todas" onClick={() => setIsOpen(false)}>Ver todas</Link>}
        </div>
      )}
    </div>
  );
};

export default CampanaNotificaciones;
