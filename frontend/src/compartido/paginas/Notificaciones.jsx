import { useState } from 'react';
import { useNotificaciones, getTimeAgo } from '../hooks/useNotificaciones';
import { activarAvisos, apagarAvisos, estadoAvisos } from '../utilidades/avisos-nuevos';
import Icono from '../componentes/Icono';
import Mensaje from '../componentes/Mensaje';
import { Cargando, Vacio } from '../componentes/Vacio';
import './Notificaciones.css';

const SOBRE_AVISOS = {
  apagados: 'Entérate aunque estés en otra pestaña o con la ventana minimizada.',
  activos: 'Te avisamos aunque estés en otra pestaña. Funciona mientras Deliveo EC siga abierto.',
  bloqueados: 'Bloqueaste los avisos de esta página. Para recibirlos, permítelos en el candado junto a la dirección.',
  inseguro: 'El navegador solo los permite en una dirección segura (https o localhost). Aquí te avisamos dentro de la página.',
  'no-hay': 'Este navegador no los admite. Aquí te avisamos dentro de la página.'
};

function AvisosDelNavegador() {
  const [estado, setEstado] = useState(estadoAvisos);
  return (
    <section className="avisos-navegador">
      <Icono nombre="campana" />
      <div>
        <h2>Avisos del navegador</h2>
        <p>{SOBRE_AVISOS[estado]}</p>
      </div>
      {estado === 'apagados' && <button type="button" className="btn btn-secondary btn-sm" onClick={async () => setEstado(await activarAvisos())}>Activar</button>}
      {estado === 'activos' && <button type="button" className="btn btn-outline btn-sm" onClick={() => setEstado(apagarAvisos())}>Desactivar</button>}
    </section>
  );
}

function Notificaciones() {
  const { notifications, unreadCount, loading, error, open, markAllAsRead, remove } = useNotificaciones(100);

  return (
    <div className="avisitos contenedor contenedor-corto">
      <header className="pagina-cabeza">
        <h1>Notificaciones</h1>
        {unreadCount > 0 && <button type="button" onClick={markAllAsRead} className="btn btn-outline btn-sm">Marcar todas como leídas</button>}
      </header>
      <AvisosDelNavegador />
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
