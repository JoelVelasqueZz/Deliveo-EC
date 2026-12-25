import { useId, useState } from 'react';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import '../paginas/acceso.css';

/** El marco de las pantallas para entrar: el formulario a un lado y la comida al otro. */
export function Acceso({ titulo, texto, error, pie, children }) {
  return (
    <div className="acceso">
      <div className="acceso-caja">
        <h1>{titulo}</h1>
        {texto && <p className="acceso-texto">{texto}</p>}
        {error && <Mensaje tipo="error">{error}</Mensaje>}
        {children}
        {pie && <p className="acceso-pie">{pie}</p>}
      </div>
      <img className="acceso-foto" src="/imagenes/portadas/palillo-cometa.webp" alt="" />
    </div>
  );
}

/** Un campo con su etiqueta. Las contraseñas se pueden ver con el ojo. */
export function Campo({ etiqueta, error, type = 'text', ...opciones }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const campo = <input id={id} type={visible ? 'text' : type} className="form-input" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...opciones} />;
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{etiqueta}</label>
      {type !== 'password' ? campo : (
        <div className="campo-con-boton">
          {campo}
          <button type="button" className="btn-icon" onClick={() => setVisible(!visible)} aria-label={visible ? 'Ocultar la contraseña' : 'Ver la contraseña'}><Icono nombre={visible ? 'oculto' : 'ojo'} /></button>
        </div>
      )}
      {error && <p id={`${id}-error`} className="field-error">{error}</p>}
    </div>
  );
}
