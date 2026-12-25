import { useState, useEffect } from 'react';
import { miRestaurante } from '../api/restaurante';
import EstadoDelLocal from '../componentes/EstadoDelLocal';
import EditorHorario from '../componentes/EditorHorario';
import { avisar } from '../../compartido/utilidades/avisos';
import { dinero, mensajeDe } from '../../compartido/utilidades/formato';
import Mensaje from '../../compartido/componentes/Mensaje';
import './Restaurante.css';

const aFormulario = (r) => ({ description: r.description ?? '', address: r.address ?? '', city: r.city ?? '', min_order: r.min_order.toFixed(2), prep_minutes: String(r.base_prep_minutes) });

function AjustesRestaurante() {
  const [perfil, setPerfil] = useState(null);
  const [campos, setCampos] = useState(null);
  const [horario, setHorario] = useState([]);
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    miRestaurante.getProfile()
      .then(({ restaurant }) => { setPerfil(restaurant); setCampos(aFormulario(restaurant)); setHorario(restaurant.hours); })
      .catch((error) => setAviso(mensajeDe(error, 'No se pudieron cargar los datos')));
  }, []);

  const guardar = async (accion) => {
    setOcupado(true);
    try {
      const { message, restaurant } = await accion();
      setPerfil(restaurant);
      avisar(message, 'bien');
    } catch (error) {
      avisar(mensajeDe(error, 'No se pudo guardar'));
    } finally {
      setOcupado(false);
    }
  };
  const guardarDatos = (e) => {
    e.preventDefault();
    guardar(() => miRestaurante.updateProfile({ ...campos, min_order: Number(campos.min_order), prep_minutes: Number(campos.prep_minutes) }));
  };
  const guardarHorario = (e) => {
    e.preventDefault();
    guardar(() => miRestaurante.updateHours(horario));
  };

  const campo = (nombre, etiqueta, opciones = {}) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`a-${nombre}`}>{etiqueta}</label>
      <input id={`a-${nombre}`} className="form-input" value={campos[nombre]} onChange={(e) => setCampos({ ...campos, [nombre]: e.target.value })} {...opciones} />
    </div>
  );

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Horario y datos</h1>
          <p>{perfil?.name ?? 'Tu restaurante'}</p>
        </div>
      </header>
      {aviso && <Mensaje tipo="error">{aviso}</Mensaje>}

      {campos && (
        <>
          <EstadoDelLocal perfil={perfil} onCambio={setPerfil} />

          <form className="panel-card" onSubmit={guardarHorario}>
            <h2>Horario</h2>
            <p className="form-hint">Hasta dos turnos por día, en hora de Ecuador. Si cierras después de medianoche, pon la hora del día siguiente. Un pedido programado que quede fuera del horario nuevo se cancela y se devuelve.</p>
            <EditorHorario hours={horario} onCambiar={setHorario} />
            <button className="btn btn-primary" disabled={ocupado}>Guardar horario</button>
          </form>

          <form className="panel-card" onSubmit={guardarDatos}>
            <h2>Datos del local</h2>
            {campo('description', 'Descripción', { maxLength: 500 })}
            <div className="form-row">
              {campo('address', 'Dirección', { maxLength: 255 })}
              {campo('city', 'Ciudad', { maxLength: 100 })}
            </div>
            <div className="form-row">
              {campo('min_order', 'Pedido mínimo ($)', { type: 'number', min: 0, max: 500, step: '0.01', required: true })}
              {campo('prep_minutes', 'Minutos de preparación habituales', { type: 'number', min: 5, max: 180, required: true })}
            </div>
            <button className="btn btn-primary" disabled={ocupado}>Guardar datos</button>
          </form>

          <section className="panel-card">
            <h2>Lo que fija la plataforma</h2>
            <p className="form-hint">Para cambiar esto, el nombre o el tipo de comida, habla con el administrador.</p>
            <dl className="filas cuenta">
              <div><dt>Comisión</dt><dd>{+(perfil.commission_rate * 100).toFixed(2)} %</dd></div>
              <div><dt>IVA</dt><dd>{+(perfil.tax_rate * 100).toFixed(2)} %</dd></div>
              <div><dt>Envío</dt><dd>{dinero(perfil.delivery_fee)}</dd></div>
            </dl>
          </section>
        </>
      )}
    </div>
  );
}

export default AjustesRestaurante;
