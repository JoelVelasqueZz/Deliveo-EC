import { Link } from 'react-router-dom';
import { dinero } from '../../compartido/utilidades/formato';
import { estadoDe } from '../../compartido/utilidades/estado-restaurante';
import Calificacion from '../../compartido/componentes/Calificacion';
import FotoPlato from '../../compartido/componentes/FotoPlato';
import Icono from '../../compartido/componentes/Icono';

function TarjetaRestaurante({ restaurante: r }) {
  const estado = estadoDe(r);
  return (
    <Link to={`/restaurants/${r.id}`} className={`tarjeta-local ${r.accepts_orders ? '' : 'tarjeta-cerrada'}`}>
      <div className="tarjeta-foto">
        <FotoPlato src={r.image_url} nombre={r.name} tipo={r.cuisine} alt="" />
        <span className={`badge ${estado.clase}`}>{estado.texto}</span>
      </div>
      <div className="tarjeta-titulo">
        <h3>{r.name}</h3>
        <Calificacion promedio={r.rating} total={r.rating_count} />
      </div>
      <p className="tarjeta-detalle">{r.matches?.length > 0 ? <><Icono nombre="buscar" /> {r.matches.join(', ')}</> : r.description}</p>
      <p className="tarjeta-datos">
        {r.cuisine && <span>{r.cuisine}</span>}
        <span>{r.prep_minutes} min{r.is_busy && ' (cocina ocupada)'}</span>
        <span>Envío {dinero(r.delivery_fee)}</span>
        {r.min_order > 0 && <span>Mínimo {dinero(r.min_order)}</span>}
      </p>
      <p className="tarjeta-horario">{estado.detalle}</p>
    </Link>
  );
}

export default TarjetaRestaurante;
