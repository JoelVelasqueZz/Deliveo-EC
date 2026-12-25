import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import ModalConfirmacion from './ModalConfirmacion';
import Icono from './Icono';
import { cerrarAviso, escucharAvisos, leerAvisos } from '../utilidades/avisos';

const ICONOS = { error: 'alerta', bien: 'listo', info: 'info' };

/** Los mensajes de abajo y la pregunta abierta, si la hay. Va una sola vez, en App. */
function Avisos() {
  const { avisos, pregunta, ventanas } = useSyncExternalStore(escucharAvisos, leerAvisos);
  const encima = ventanas.at(-1);
  const mensajes = (
    <div className="avisos" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className={`aviso aviso-${a.tipo}`} role={a.tipo === 'error' ? 'alert' : 'status'}>
          <Icono nombre={ICONOS[a.tipo]} />
          <p>{a.texto}</p>
          {a.accion && <button type="button" className="aviso-accion" onClick={() => { cerrarAviso(a.id); a.accion.alPulsar(); }}>{a.accion.texto}</button>}
          <button type="button" className="btn-icon btn-sm" onClick={() => cerrarAviso(a.id)} aria-label="Cerrar aviso"><Icono nombre="cerrar" /></button>
        </div>
      ))}
    </div>
  );
  return (
    <>
      {encima ? createPortal(mensajes, encima) : mensajes}
      {pregunta && (
        <ModalConfirmacion titulo={pregunta.titulo} confirmar={pregunta.confirmar} cancelar={pregunta.cancelar} peligro={pregunta.peligro}
          onConfirmar={() => pregunta.responder(true)} onCancelar={() => pregunta.responder(false)}>
          {pregunta.texto && <p>{pregunta.texto}</p>}
        </ModalConfirmacion>
      )}
    </>
  );
}

export default Avisos;
