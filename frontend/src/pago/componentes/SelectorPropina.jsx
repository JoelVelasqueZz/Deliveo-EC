import { useState } from 'react';
import { dinero } from '../../compartido/utilidades/formato';

const SUGERIDAS = [1, 2, 3];
const MAXIMA = 100;

/** Botones de propina y un monto libre. "valor" es un número con dos decimales como mucho. */
function SelectorPropina({ valor, onCambiar, conCero = true }) {
  const [otro, setOtro] = useState('');
  const elegir = (monto) => { setOtro(''); onCambiar(monto); };
  const escribir = (texto) => {
    if (!/^\d{0,3}([.,]\d{0,2})?$/.test(texto)) return;
    setOtro(texto);
    onCambiar(Math.min(Number(texto.replace(',', '.')) || 0, MAXIMA));
  };
  return (
    <div className="fichas propina">
      {conCero && <button type="button" className={`ficha ${valor === 0 && !otro ? 'active' : ''}`} onClick={() => elegir(0)}>Sin propina</button>}
      {SUGERIDAS.map((monto) => (
        <button key={monto} type="button" className={`ficha ${valor === monto && !otro ? 'active' : ''}`} onClick={() => elegir(monto)}>{dinero(monto)}</button>
      ))}
      <input className={`form-input ${otro ? 'active' : ''}`} inputMode="decimal" placeholder="Otro monto" aria-label="Otro monto de propina" value={otro} onChange={(e) => escribir(e.target.value)} />
    </div>
  );
}

export default SelectorPropina;
