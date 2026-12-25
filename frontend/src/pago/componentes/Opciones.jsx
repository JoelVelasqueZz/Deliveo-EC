import Icono from '../../compartido/componentes/Icono';

/** Un grupo de opciones para elegir una: cómo se entrega, cuándo y con qué se paga. */
function Opciones({ nombre, etiqueta, opciones, valor, onCambiar }) {
  return (
    <div className="opciones" role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o) => (
        <label key={o.valor} className={`opcion ${valor === o.valor ? 'active' : ''} ${o.desactivada ? 'disabled' : ''}`}>
          <input type="radio" name={nombre} value={o.valor} checked={valor === o.valor} disabled={o.desactivada} onChange={() => onCambiar(o.valor)} />
          <Icono nombre={o.icono} />
          <span><strong>{o.nombre}</strong><small>{o.detalle}</small></span>
        </label>
      ))}
    </div>
  );
}

export default Opciones;
