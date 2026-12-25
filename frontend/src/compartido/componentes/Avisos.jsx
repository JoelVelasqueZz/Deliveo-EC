import { useSyncExternalStore } from 'react';
import ModalConfirmacion from './ModalConfirmacion';
import Icono from './Icono';
import { cerrarAviso, escucharAvisos, leerAvisos } from '../utilidades/avisos';

const ICONOS = { error: 'alerta', bien: 'listo', info: 'info' };

/** Los mensajes de abajo y la pregunta abierta, si la hay. Va una sola vez, en App. */
function Avisos() {
  const { avisos, pregunta } = useSyncExternalStore(escucharAvisos, leerAvisos);
  return (
    <>
      <div className="avisos" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso aviso-${a.tipo}`} role={a.tipo === 'error' ? 'alert' : 'status'}>
            <Icono nombre={ICONOS[a.tipo]} />
            <p>{a.texto}</p>
            <button type="button" className="btn-icon btn-sm" onClick={() => cerrarAviso(a.id)} aria-label="Cerrar aviso"><Icono nombre="cerrar" /></button>
          </div>
        ))}
      </div>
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
