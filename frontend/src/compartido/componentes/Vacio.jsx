import Icono from './Icono';

/** Lo que se ve cuando no hay nada, o cuando algo no se pudo cargar. "children" es la salida: un botón o un enlace. */
export function Vacio({ icono = 'plato', titulo, texto, children }) {
  return (
    <div className="vacio">
      <Icono nombre={icono} />
      <h2>{titulo}</h2>
      {texto && <p>{texto}</p>}
      {children && <div className="vacio-salida">{children}</div>}
    </div>
  );
}

export const Cargando = ({ texto = 'Cargando...' }) => <div className="cargando" role="status"><span className="giro" aria-hidden="true" /><p>{texto}</p></div>;
