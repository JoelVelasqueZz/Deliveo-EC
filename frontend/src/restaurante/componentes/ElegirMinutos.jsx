/** Minutos con opciones rápidas y un campo libre. "valor" es texto, como se escribe. */
function ElegirMinutos({ id, etiqueta, opciones, valor, onCambiar, min, max }) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{etiqueta}</label>
      <div className="minutes-options">
        {opciones.map((m) => (
          <button key={m} type="button" className={`minutes-chip ${Number(valor) === m ? 'active' : ''}`} onClick={() => onCambiar(String(m))}>{m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`}</button>
        ))}
        <input id={id} type="number" className="form-input" min={min} max={max} required value={valor} onChange={(e) => onCambiar(e.target.value)} />
      </div>
    </div>
  );
}

export default ElegirMinutos;
