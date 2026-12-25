import Ventana from './Ventana';

/** Una pregunta con dos salidas. Escape y tocar fuera equivalen a decir que no. */
function ModalConfirmacion({ titulo, children, confirmar, cancelar = 'Cancelar', peligro, ocupado, onConfirmar, onCancelar }) {
  const cerrar = () => { if (!ocupado) onCancelar(); }; // lo que ya se está guardando no se cancela cerrando
  return (
    <Ventana titulo={titulo} ancho="corta" onCerrar={cerrar} pie={(
      <>
        <button type="button" className="btn btn-secondary" onClick={onCancelar} disabled={ocupado}>{cancelar}</button>
        <button type="button" className={`btn ${peligro ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirmar} disabled={ocupado} data-foco>{confirmar}</button>
      </>
    )}>
      {children}
    </Ventana>
  );
}

export default ModalConfirmacion;
