import Ventana from './Ventana';
import Mensaje from './Mensaje';

/** Un formulario en una ventana. */
function Dialogo({ titulo, confirmar, peligro, ocupado, desactivado, error, ancho, onEnviar, onCerrar, children }) {
  return (
    <Ventana titulo={titulo} como="form" ancho={ancho} onCerrar={onCerrar} onSubmit={(e) => { e.preventDefault(); onEnviar(); }} pie={(
      <>
        <button type="button" className="btn btn-secondary" onClick={onCerrar}>Volver</button>
        <button type="submit" className={`btn ${peligro ? 'btn-danger' : 'btn-primary'}`} disabled={ocupado || desactivado}>{ocupado ? 'Guardando...' : confirmar}</button>
      </>
    )}>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {children}
    </Ventana>
  );
}

export default Dialogo;
