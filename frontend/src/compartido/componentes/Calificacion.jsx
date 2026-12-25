import Icono from './Icono';

/** "★ 4.6 (12)". Sin reseñas no muestra nada, o "Nuevo" si se pide. */
function Calificacion({ promedio, total, vacio = 'Nuevo' }) {
  if (!total) return vacio ? <span className="rating rating-empty">{vacio}</span> : null;
  return <span className="rating" title={`${total} ${total === 1 ? 'reseña' : 'reseñas'}`}><Icono nombre="estrella" /> {Number(promedio).toFixed(1)} <small>({total})</small></span>;
}

export default Calificacion;
