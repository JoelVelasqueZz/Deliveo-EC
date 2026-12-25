import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { restaurantService } from '../api/restaurantes';
import Dialogo from '../../compartido/componentes/Dialogo';
import FotoPlato from '../../compartido/componentes/FotoPlato';
import Icono from '../../compartido/componentes/Icono';
import { Cargando } from '../../compartido/componentes/Vacio';
import Mensaje from '../../compartido/componentes/Mensaje';
import ModalConfirmacion from '../../compartido/componentes/ModalConfirmacion';
import Calificacion from '../../compartido/componentes/Calificacion';
import { estadoDe } from '../../compartido/utilidades/estado-restaurante';
import { avisar } from '../../compartido/utilidades/avisos';
import { dinero, mensajeDe } from '../../compartido/utilidades/formato';
import './GestionRestaurantes.css';

const NUEVO = { name: '', cuisine: '', description: '', address: '', city: '', commission: '20', tax: '15', delivery_fee: '2.50' };
const aFormulario = (r) => ({
  name: r.name, cuisine: r.cuisine ?? '', description: r.description ?? '', address: r.address ?? '', city: r.city ?? '',
  commission: String(+(r.commission_rate * 100).toFixed(2)), tax: String(+(r.tax_rate * 100).toFixed(2)), delivery_fee: r.delivery_fee.toFixed(2)
});
// En la pantalla son porcentajes; el servidor guarda la tasa
const aTasa = (porcentaje) => Math.round(Number(porcentaje) * 100) / 10000;

function GestionRestaurantes() {
  const [restaurantes, setRestaurantes] = useState(null);
  const [cuentas, setCuentas] = useState([]);
  const [aviso, setAviso] = useState(''); // lo último que falló
  const [formulario, setFormulario] = useState(null); // { id?, campos }
  const [cuenta, setCuenta] = useState(null); // { restaurante, name, email }
  const [porSuspender, setPorSuspender] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([restaurantService.getAll(), restaurantService.getAccounts()]);
      setRestaurantes(r.restaurants);
      setCuentas(c.accounts);
    } catch (error) {
      setAviso(mensajeDe(error, 'No se pudieron cargar los restaurantes'));
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  /** Hace un cambio, avisa cómo salió y vuelve a cargar. Devuelve si funcionó. */
  const hacer = async (accion) => {
    setOcupado(true);
    try {
      const { message } = await accion();
      setAviso('');
      avisar(message, 'bien');
      await cargar();
      return true;
    } catch (error) {
      setAviso(mensajeDe(error, 'No se pudo guardar'));
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const guardar = async () => {
    const { commission, tax, delivery_fee: envio, ...textos } = formulario.campos;
    const campos = { ...textos, commission_rate: aTasa(commission), tax_rate: aTasa(tax), delivery_fee: Number(envio) };
    if (await hacer(() => (formulario.id ? restaurantService.update(formulario.id, campos) : restaurantService.create(campos)))) setFormulario(null);
  };
  const crearCuenta = async () => {
    if (await hacer(() => restaurantService.createAccount({ restaurant_id: cuenta.restaurante.id, name: cuenta.name, email: cuenta.email }))) setCuenta(null);
  };
  const cambiarEstado = async (r, status) => { if (await hacer(() => restaurantService.setStatus(r.id, status))) setPorSuspender(null); };

  const campo = (nombre, etiqueta, opciones = {}) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`r-${nombre}`}>{etiqueta}</label>
      <input id={`r-${nombre}`} className="form-input" value={formulario.campos[nombre]} {...opciones}
        onChange={(e) => setFormulario({ ...formulario, campos: { ...formulario.campos, [nombre]: e.target.value } })} />
    </div>
  );

  const abrir = (que, valor) => { setAviso(''); que(valor); };

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Restaurantes</h1>
          <p>Datos, comisión y cuenta de cada uno</p>
        </div>
        <button className="btn btn-primary" onClick={() => abrir(setFormulario, { campos: NUEVO })}><Icono nombre="mas" /> Nuevo restaurante</button>
      </header>
      {aviso && !formulario && !cuenta && <Mensaje tipo="error">{aviso}</Mensaje>}
      {!restaurantes && !aviso && <Cargando texto="Cargando restaurantes..." />}

      <div className="locales">
        {(restaurantes ?? []).map((r) => {
          const estado = estadoDe(r);
          const suya = cuentas.find((c) => c.restaurant_id === r.id);
          return (
            <article key={r.id} className={r.status === 'active' ? '' : 'suspendido'}>
              <header>
                <FotoPlato src={r.image_url} nombre={r.name} tipo={r.cuisine} alt="" />
                <div>
                  <h2>{r.name}</h2>
                  <p>{r.cuisine || 'Sin tipo de comida'}</p>
                  <Calificacion promedio={r.rating} total={r.rating_count} vacio="Sin reseñas" />
                </div>
                <span className={`badge ${estado.clase}`}>{estado.texto}</span>
              </header>
              <dl>
                <div><dt>Comisión</dt><dd>{+(r.commission_rate * 100).toFixed(2)} %</dd></div>
                <div><dt>IVA</dt><dd>{+(r.tax_rate * 100).toFixed(2)} %</dd></div>
                <div><dt>Envío</dt><dd>{dinero(r.delivery_fee)}</dd></div>
                <div><dt>Mínimo</dt><dd>{dinero(r.min_order)}</dd></div>
              </dl>
              <p className="locales-cuenta">
                <Icono nombre="persona" /> {suya ? <span>{suya.email} {!suya.last_login && <button className="link-button" disabled={ocupado} onClick={() => hacer(() => restaurantService.resendInvitation(suya.id))}>Reenviar invitación</button>}</span> : 'Sin cuenta todavía'}
              </p>
              <footer className="panel-acciones">
                <button className="btn btn-outline btn-sm" onClick={() => abrir(setFormulario, { id: r.id, campos: aFormulario(r) })}><Icono nombre="editar" /> Editar</button>
                <Link to={`/admin/menu?restaurante=${r.id}`} className="btn btn-outline btn-sm"><Icono nombre="libro" /> Menú</Link>
                {!suya && <button className="btn btn-outline btn-sm" onClick={() => abrir(setCuenta, { restaurante: r, name: r.name, email: '' })}><Icono nombre="persona" /> Crear cuenta</button>}
                {r.status === 'active'
                  ? <button className="btn btn-danger-suave btn-sm" onClick={() => abrir(setPorSuspender, r)}>Suspender</button>
                  : <button className="btn btn-success btn-sm" disabled={ocupado} onClick={() => cambiarEstado(r, 'active')}>Activar</button>}
              </footer>
            </article>
          );
        })}
      </div>

      {formulario && (
        <Dialogo titulo={formulario.id ? 'Editar restaurante' : 'Nuevo restaurante'} confirmar="Guardar" ocupado={ocupado} error={aviso} onCerrar={() => abrir(setFormulario, null)} onEnviar={guardar}>
          {campo('name', 'Nombre', { required: true, maxLength: 255 })}
          {campo('cuisine', 'Tipo de comida', { maxLength: 50 })}
          {campo('description', 'Descripción', { maxLength: 500 })}
          <div className="form-row">
            {campo('address', 'Dirección', { maxLength: 255 })}
            {campo('city', 'Ciudad', { maxLength: 100 })}
          </div>
          <div className="form-row tres">
            {campo('commission', 'Comisión (%)', { type: 'number', min: 0, max: 50, step: '0.01', required: true })}
            {campo('tax', 'IVA (%)', { type: 'number', min: 0, max: 50, step: '0.01', required: true })}
            {campo('delivery_fee', 'Envío ($)', { type: 'number', min: 0, max: 50, step: '0.01', required: true })}
          </div>
          <p className="form-hint">Los pedidos ya hechos conservan la comisión, el IVA y el envío con los que se pagaron.</p>
        </Dialogo>
      )}

      {cuenta && (
        <Dialogo titulo={`Cuenta de ${cuenta.restaurante.name}`} confirmar="Crear cuenta" ocupado={ocupado} error={aviso} onCerrar={() => abrir(setCuenta, null)} onEnviar={crearCuenta}>
          <div className="form-group">
            <label className="form-label" htmlFor="c-name">Nombre</label>
            <input id="c-name" className="form-input" required maxLength={100} value={cuenta.name} onChange={(e) => setCuenta({ ...cuenta, name: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="c-email">Correo electrónico</label>
            <input id="c-email" type="email" className="form-input" required maxLength={255} value={cuenta.email} onChange={(e) => setCuenta({ ...cuenta, email: e.target.value })} />
          </div>
          <p className="form-hint">Recibirá un enlace, válido por 48 horas, para poner su contraseña.</p>
        </Dialogo>
      )}

      {porSuspender && (
        <ModalConfirmacion titulo={`¿Suspender ${porSuspender.name}?`} confirmar="Suspender" peligro ocupado={ocupado}
          onConfirmar={() => cambiarEstado(porSuspender, 'suspended')} onCancelar={() => setPorSuspender(null)}>
          <p>Dejará de aparecer en la lista. Terminará los pedidos que ya aceptó; los demás se cancelan y se reembolsan.</p>
        </ModalConfirmacion>
      )}
    </div>
  );
}

export default GestionRestaurantes;
