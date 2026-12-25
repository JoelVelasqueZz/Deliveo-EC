import Icono from './Icono';

const TIPOS = { error: 'alerta', warning: 'reloj', success: 'listo', info: 'info' };

/** Un mensaje dentro de la página. tipo: 'error' | 'warning' | 'success' | 'info' */
function Mensaje({ tipo = 'info', icono, children, className = '' }) {
  return (
    <div className={`alert alert-${tipo} ${className}`} role={tipo === 'error' ? 'alert' : 'status'}>
      <Icono nombre={icono ?? TIPOS[tipo]} />
      <div>{typeof children === 'string' ? <p>{children}</p> : children}</div>
    </div>
  );
}

export default Mensaje;
