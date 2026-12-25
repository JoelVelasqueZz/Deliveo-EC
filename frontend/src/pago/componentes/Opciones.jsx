/** Un grupo de opciones para elegir una, con el mismo aspecto que los métodos de pago. */
function Opciones({ nombre, etiqueta, opciones, valor, onCambiar }) {
  return (
    <div className="option-grid" role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o) => (
        <label key={o.valor} className={`payment-option checkout-option ${valor === o.valor ? 'active' : ''} ${o.desactivada ? 'disabled' : ''}`}>
          <input type="radio" name={nombre} value={o.valor} checked={valor === o.valor} disabled={o.desactivada} onChange={() => onCambiar(o.valor)} />
          <div className="payment-info">
            <span className="payment-icon">{o.emoji}</span>
            <div className="payment-details">
              <span className="payment-name">{o.nombre}</span>
              <span className="payment-desc">{o.detalle}</span>
            </div>
          </div>
        </label>
      ))}
    </div>
  );
}

export default Opciones;
