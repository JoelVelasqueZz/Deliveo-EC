import { useState } from 'react';
import Icono from '../../compartido/componentes/Icono';
import './Pin.css';

/** Donde el repartidor o el restaurante escribe el PIN que le dicta el cliente. */
function EntradaPin({ bloqueado, ocupado, onConfirmar }) {
  const [pin, setPin] = useState('');
  if (bloqueado) return <p className="pin-bloqueado"><Icono nombre="candado" /> El PIN se bloqueó por varios intentos. Pide al cliente que genere otro desde su pedido.</p>;
  const enviar = async (e) => {
    e.preventDefault();
    if (!await onConfirmar(pin)) setPin('');
  };
  return (
    <form className="pin-form" onSubmit={enviar}>
      <input className="form-input pin-input" inputMode="numeric" autoComplete="off" placeholder="PIN" aria-label="PIN que dicta el cliente" value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} />
      <button type="submit" className="btn btn-primary" disabled={ocupado || pin.length !== 4}>{ocupado ? 'Comprobando...' : 'Entregar'}</button>
    </form>
  );
}

export default EntradaPin;
