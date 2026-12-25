import { useState, useEffect } from 'react';
import { miRestaurante } from '../api/restaurante';
import EstadoDelLocal from '../componentes/EstadoDelLocal';
import EditorHorario from '../componentes/EditorHorario';
import { dinero, mensajeDe } from '../../compartido/utilidades/formato';
import '../../compartido/estilos/paneles.css';
import './Restaurante.css';

const aFormulario = (r) => ({ description: r.description ?? '', address: r.address ?? '', city: r.city ?? '', min_order: r.min_order.toFixed(2), prep_minutes: String(r.base_prep_minutes) });

function AjustesRestaurante() {
  const [perfil, setPerfil] = useState(null);
  const [campos, setCampos] = useState(null);
  const [horario, setHorario] = useState([]);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    miRestaurante.getProfile()
      .then(({ restaurant }) => { setPerfil(restaurant); setCampos(aFormulario(restaurant)); setHorario(restaurant.hours); })
      .catch((error) => setAviso({ tipo: 'error', texto: mensajeDe(error, 'No se pudieron cargar los datos') }));
  }, []);

  const guardar = async (accion) => {
    setOcupado(true);
    try {
      const { message, restaurant } = await accion();
      setPerfil(restaurant);
      setAviso({ tipo: 'success', texto: message });
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeDe(error, 'No se pudo guardar') });
    } finally {
      setOcupado(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
      <div className="container container-6xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">⚙️ Horario y datos</h1>
            <p className="text-lg text-muted">{perfil?.name ?? 'Tu restaurante'}</p>
          </div>
        </div>

        {aviso && <div className={`alert alert-${aviso.tipo}`} role="status"><span>{aviso.tipo === 'error' ? '⚠️' : '✅'}</span><p>{aviso.texto}</p></div>}

        {campos && (
          <>
            <EstadoDelLocal perfil={perfil} onCambio={setPerfil} />

            <form className="panel-card" onSubmit={guardarHorario}>
              <h2>🕒 Horario</h2>
              <p className="form-hint">Hasta dos turnos por día, en hora de Ecuador. Si cierras después de medianoche, pon la hora del día siguiente. Un pedido programado que quede fuera del horario nuevo se cancela y se devuelve.</p>
              <EditorHorario hours={horario} onCambiar={setHorario} />
              <button className="btn btn-primary" disabled={ocupado}>Guardar horario</button>
            </form>

            <form className="panel-card" onSubmit={guardarDatos}>
              <h2>🏪 Datos del local</h2>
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
              <h2>🔒 Lo que fija la plataforma</h2>
              <p>Comisión: <strong>{+(perfil.commission_rate * 100).toFixed(2)} %</strong> · IVA: <strong>{+(perfil.tax_rate * 100).toFixed(2)} %</strong> · Envío: <strong>{dinero(perfil.delivery_fee)}</strong></p>
              <p className="form-hint">Para cambiar esto, el nombre o el tipo de comida, habla con el administrador.</p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default AjustesRestaurante;
