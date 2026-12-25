import { useId } from 'react';
import './Estrellas.css';

/** De 1 a 5 estrellas. Con onCambiar se eligen, también con el teclado; sin él, solo se ven. */
function Estrellas({ valor, onCambiar, nombre }) {
  const grupo = useId();
  if (!onCambiar) return <span className="stars" role="img" aria-label={`${valor} de 5 estrellas`}>{'★'.repeat(valor)}<span>{'★'.repeat(5 - valor)}</span></span>;
  return (
    <fieldset className="stars-input">
      <legend>{nombre}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={n <= valor ? 'on' : ''}>
          <input type="radio" name={grupo} value={n} checked={valor === n} onChange={() => onCambiar(n)} aria-label={`${nombre}: ${n} de 5`} />★
        </label>
      ))}
    </fieldset>
  );
}

export default Estrellas;
