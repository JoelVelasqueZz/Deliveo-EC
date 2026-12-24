import { Link } from 'react-router-dom';
import { dinero } from '../../compartido/utilidades/formato';
import { estadoDe } from '../../compartido/utilidades/estado-restaurante';
import PortadaRestaurante from './PortadaRestaurante';
import Calificacion from '../../compartido/componentes/Calificacion';

function TarjetaRestaurante({ restaurante: r, retraso }) {
  const estado = estadoDe(r);
  return (
    <Link to={`/restaurants/${r.id}`} className={`restaurant-card card animate-food-appear ${r.accepts_orders ? '' : 'restaurant-closed'}`} style={{ animationDelay: retraso }}>
      <div className="restaurant-cover">
        <PortadaRestaurante restaurante={r} />
        <span className={`badge ${estado.clase} restaurant-state`}>{estado.texto}</span>
      </div>
      <div className="restaurant-body">
        <div className="restaurant-title-row">
          <h3 className="restaurant-name">{r.name}</h3>
          <Calificacion promedio={r.rating} total={r.rating_count} />
        </div>
        <p className="restaurant-cuisine">{r.cuisine}</p>
        {r.matches?.length > 0
          ? <p className="restaurant-description">🔍 {r.matches.join(', ')}</p>
          : <p className="restaurant-description">{r.description}</p>}
        <div className="restaurant-facts">
          <span>⏱️ {r.prep_minutes} min{r.is_busy && ' (cocina ocupada)'}</span>
          <span>🛵 Envío {dinero(r.delivery_fee)}</span>
          {r.min_order > 0 && <span>🧾 Mínimo {dinero(r.min_order)}</span>}
        </div>
        <p className="restaurant-hours">{estado.detalle}</p>
      </div>
    </Link>
  );
}

export default TarjetaRestaurante;
