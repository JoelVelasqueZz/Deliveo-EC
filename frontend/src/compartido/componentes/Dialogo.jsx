/** Un formulario en una ventana, con los estilos de las de administración. */
function Dialogo({ titulo, confirmar, peligro, ocupado, desactivado, error, onEnviar, onCerrar, children }) {
  return (
    <div className="modal-overlay" onClick={onCerrar}>
      <form className="modal-content" onSubmit={(e) => { e.preventDefault(); onEnviar(); }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{titulo}</h2>
          <button type="button" className="modal-close" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div className="modal-body">
          {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}
          {children}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onCerrar}>Volver</button>
          <button type="submit" className={`btn ${peligro ? 'btn-danger' : 'btn-primary'}`} disabled={ocupado || desactivado}>{ocupado ? 'Guardando...' : confirmar}</button>
        </div>
      </form>
    </div>
  );
}

export default Dialogo;
