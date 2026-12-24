import { useEffect } from 'react';
import './ModalConfirmacion.css';

/** Una pregunta con dos salidas. Escape y tocar fuera equivalen a decir que no. */
function ModalConfirmacion({ titulo, children, confirmar, cancelar = 'Cancelar', peligro, ocupado, onConfirmar, onCancelar }) {
  useEffect(() => {
    const alPulsar = (e) => e.key === 'Escape' && onCancelar();
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [onCancelar]);

  return (
    <div className="confirm-overlay" onClick={onCancelar}>
      <div className="confirm-box animate-scale-in" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <h3 className="heading-4">{titulo}</h3>
        <div className="confirm-text">{children}</div>
        <div className="confirm-actions">
          <button className="btn btn-outline-secondary" onClick={onCancelar} disabled={ocupado}>{cancelar}</button>
          <button className={`btn ${peligro ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirmar} disabled={ocupado} autoFocus>{confirmar}</button>
        </div>
      </div>
    </div>
  );
}

export default ModalConfirmacion;
