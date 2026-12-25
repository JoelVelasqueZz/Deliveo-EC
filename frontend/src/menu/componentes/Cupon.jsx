import Icono from '../../compartido/componentes/Icono';
import './Cupon.css';

const VALOR = {
  percentage: (c) => [`${+c.value} %`, 'de descuento'],
  fixed: (c) => [`$${Number.isInteger(+c.value) ? +c.value : Number(c.value).toFixed(2)}`, 'de descuento'],
  free_shipping: () => ['Envío', 'gratis']
};
const donde = (c) => (c.restaurant_name ? `Solo en ${c.restaurant_name}` : c.is_personal ? 'Solo para ti' : 'En todos los restaurantes');

/** Un cupón con su talón: a la izquierda lo que vale, a la derecha cómo se usa. */
function Cupon({ cupon: c, detalles = [], apagado, copiado, onCopiar, children }) {
  const [valor, texto] = VALOR[c.type]?.(c) ?? ['', ''];
  return (
    <article className={`cupon ${apagado ? 'cupon-apagado' : ''}`}>
      <p className="cupon-valor"><strong>{valor}</strong> {texto}</p>
      <div className="cupon-cuerpo">
        <h3>{c.name}</h3>
        <p className="cupon-donde">{donde(c)}</p>
        {c.description && <p>{c.description}</p>}
        <ul>{detalles.filter(Boolean).map((d) => <li key={d}>{d}</li>)}</ul>
        <div className="cupon-acciones">
          <code>{c.code}</code>
          {onCopiar && <button type="button" className="btn btn-outline btn-sm" onClick={onCopiar}><Icono nombre={copiado ? 'listo' : 'copiar'} /> {copiado ? 'Copiado' : 'Copiar'}</button>}
          {children}
        </div>
      </div>
    </article>
  );
}

export default Cupon;
