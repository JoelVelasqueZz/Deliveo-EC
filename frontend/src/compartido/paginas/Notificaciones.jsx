import { useNotificaciones, getTimeAgo } from '../hooks/useNotificaciones';
import Icono from '../componentes/Icono';
import Mensaje from '../componentes/Mensaje';
import { Cargando, Vacio } from '../componentes/Vacio';
import './Notificaciones.css';

function Notificaciones() {
  const { notifications, unreadCount, loading, error, open, markAllAsRead, remove } = useNotificaciones(100);

  return (
    <div className="avisitos contenedor contenedor-corto">
      <header className="pagina-cabeza">
        <h1>Notificaciones</h1>
        {unreadCount > 0 && <button type="button" onClick={markAllAsRead} className="btn btn-outline btn-sm">Marcar todas como leídas</button>}
      </header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {loading ? <Cargando texto="Cargando notificaciones..." /> : notifications.length === 0 ? (
        <Vacio icono="campana" titulo="No tienes notificaciones" texto="Aquí te contaremos cómo van tus pedidos." />
      ) : (
        <ul>
          {notifications.map((notif) => (
            <li key={notif.id}>
              <button type="button" className={`avisito ${notif.is_read ? '' : 'sin-leer'}`} onClick={() => open(notif)}>
                <strong>{notif.title}</strong>
                <span>{notif.message}</span>
                <small>{getTimeAgo(notif.created_at)}</small>
              </button>
              <button type="button" className="btn-icon" onClick={() => remove(notif.id)} aria-label={`Eliminar: ${notif.title}`}><Icono nombre="borrar" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default Notificaciones;
