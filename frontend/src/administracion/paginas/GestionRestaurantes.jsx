import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { restaurantService } from '../api/restaurantes';
import ModalConfirmacion from '../../compartido/componentes/ModalConfirmacion';
import Calificacion from '../../compartido/componentes/Calificacion';
import { estadoDe } from '../../compartido/utilidades/estado-restaurante';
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
  const [aviso, setAviso] = useState(null); // { tipo, texto }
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
      setAviso({ tipo: 'error', texto: mensajeDe(error, 'Error al cargar los restaurantes') });
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  /** Hace un cambio, avisa cómo salió y vuelve a cargar. Devuelve si funcionó. */
  const hacer = async (accion) => {
    setOcupado(true);
    try {
      const { message } = await accion();
      setAviso({ tipo: 'success', texto: message });
      await cargar();
      return true;
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeDe(error, 'No se pudo guardar') });
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const guardar = async (e) => {
    e.preventDefault();
    const { commission, tax, delivery_fee: envio, ...textos } = formulario.campos;
    const campos = { ...textos, commission_rate: aTasa(commission), tax_rate: aTasa(tax), delivery_fee: Number(envio) };
    if (await hacer(() => (formulario.id ? restaurantService.update(formulario.id, campos) : restaurantService.create(campos)))) setFormulario(null);
  };
  const crearCuenta = async (e) => {
    e.preventDefault();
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

  return (
    <div className="restaurants-management">
      <div className="container container-7xl">
        <div className="admin-header animate-fade-in-up">
          <div>
            <h1 className="heading-1">🏪 Restaurantes</h1>
            <p className="text-lg text-muted">Datos, comisión y cuenta de cada restaurante</p>
          </div>
          <div className="restaurants-actions">
            <button className="btn btn-primary" onClick={() => setFormulario({ campos: NUEVO })}>➕ Nuevo restaurante</button>
            <Link to="/admin/dashboard" className="btn btn-secondary">← Volver al Dashboard</Link>
          </div>
        </div>

        {aviso && <div className={`alert alert-${aviso.tipo}`} role="status"><span>{aviso.tipo === 'error' ? '⚠️' : '✅'}</span><p>{aviso.texto}</p></div>}

        <div className="restaurants-list">
          {(restaurantes ?? []).map((r) => {
            const estado = estadoDe(r);
            const suya = cuentas.find((c) => c.restaurant_id === r.id);
            return (
              <article key={r.id} className="restaurant-admin-card">
                <header>
                  <div>
                    <h2>{r.name}</h2>
                    <p>{r.cuisine || 'Sin tipo de comida'} · <Calificacion promedio={r.rating} total={r.rating_count} vacio="Sin reseñas" /></p>
                  </div>
                  <span className={`badge ${estado.clase}`}>{estado.texto}</span>
                </header>
                <dl>
                  <div><dt>Comisión</dt><dd>{+(r.commission_rate * 100).toFixed(2)} %</dd></div>
                  <div><dt>IVA</dt><dd>{+(r.tax_rate * 100).toFixed(2)} %</dd></div>
                  <div><dt>Envío</dt><dd>{dinero(r.delivery_fee)}</dd></div>
                  <div><dt>Mínimo</dt><dd>{dinero(r.min_order)}</dd></div>
                </dl>
                <p className="restaurant-account">
                  👤 {suya ? <>{suya.email} {!suya.last_login && <button className="link-button" disabled={ocupado} onClick={() => hacer(() => restaurantService.resendInvitation(suya.id))}>Reenviar invitación</button>}</> : 'Sin cuenta todavía'}
                </p>
                <footer>
                  <button className="btn btn-outline-secondary btn-sm" onClick={() => setFormulario({ id: r.id, campos: aFormulario(r) })}>✏️ Editar</button>
                  <Link to={`/admin/menu?restaurante=${r.id}`} className="btn btn-outline-secondary btn-sm">🍽️ Menú</Link>
                  {!suya && <button className="btn btn-outline-secondary btn-sm" onClick={() => setCuenta({ restaurante: r, name: r.name, email: '' })}>👤 Crear cuenta</button>}
                  {r.status === 'active'
                    ? <button className="btn btn-danger btn-sm" onClick={() => setPorSuspender(r)}>⛔ Suspender</button>
                    : <button className="btn btn-success btn-sm" disabled={ocupado} onClick={() => cambiarEstado(r, 'active')}>✅ Activar</button>}
                </footer>
              </article>
            );
          })}
        </div>
        {!restaurantes && !aviso && <p className="restaurants-loading">Cargando restaurantes...</p>}

        {formulario && (
          <div className="modal-overlay" onClick={() => setFormulario(null)}>
            <form className="modal-content" onSubmit={guardar} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2 className="modal-title">{formulario.id ? 'Editar restaurante' : 'Nuevo restaurante'}</h2>
                <button type="button" className="modal-close" onClick={() => setFormulario(null)} aria-label="Cerrar">✕</button>
              </div>
              <div className="modal-body">
                {aviso?.tipo === 'error' && <div className="alert alert-error" role="alert">⚠️ {aviso.texto}</div>}
                {campo('name', 'Nombre *', { required: true, maxLength: 255 })}
                {campo('cuisine', 'Tipo de comida', { maxLength: 50 })}
                {campo('description', 'Descripción', { maxLength: 500 })}
                <div className="form-row">
                  {campo('address', 'Dirección', { maxLength: 255 })}
                  {campo('city', 'Ciudad', { maxLength: 100 })}
                </div>
                <div className="form-row">
                  {campo('commission', 'Comisión (%)', { type: 'number', min: 0, max: 50, step: '0.01', required: true })}
                  {campo('tax', 'IVA (%)', { type: 'number', min: 0, max: 50, step: '0.01', required: true })}
                  {campo('delivery_fee', 'Envío ($)', { type: 'number', min: 0, max: 50, step: '0.01', required: true })}
                </div>
                <p className="form-hint">Los pedidos ya hechos conservan la comisión, el IVA y el envío con los que se pagaron.</p>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setFormulario(null)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={ocupado}>{ocupado ? 'Guardando...' : 'Guardar'}</button>
              </div>
            </form>
          </div>
        )}

        {cuenta && (
          <div className="modal-overlay" onClick={() => setCuenta(null)}>
            <form className="modal-content" onSubmit={crearCuenta} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2 className="modal-title">Cuenta de {cuenta.restaurante.name}</h2>
                <button type="button" className="modal-close" onClick={() => setCuenta(null)} aria-label="Cerrar">✕</button>
              </div>
              <div className="modal-body">
                {aviso?.tipo === 'error' && <div className="alert alert-error" role="alert">⚠️ {aviso.texto}</div>}
                <div className="form-group">
                  <label className="form-label" htmlFor="c-name">Nombre *</label>
                  <input id="c-name" className="form-input" required maxLength={100} value={cuenta.name} onChange={(e) => setCuenta({ ...cuenta, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="c-email">Correo *</label>
                  <input id="c-email" type="email" className="form-input" required maxLength={255} value={cuenta.email} onChange={(e) => setCuenta({ ...cuenta, email: e.target.value })} />
                </div>
                <p className="form-hint">Recibirá un enlace, válido por 48 horas, para poner su contraseña.</p>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setCuenta(null)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={ocupado}>{ocupado ? 'Creando...' : 'Crear cuenta'}</button>
              </div>
            </form>
          </div>
        )}

        {porSuspender && (
          <ModalConfirmacion titulo={`¿Suspender ${porSuspender.name}?`} confirmar="Suspender" peligro ocupado={ocupado}
            onConfirmar={() => cambiarEstado(porSuspender, 'suspended')} onCancelar={() => setPorSuspender(null)}>
            <p>Dejará de aparecer en la lista. Terminará los pedidos que ya aceptó; los demás se cancelan y se reembolsan.</p>
          </ModalConfirmacion>
        )}
      </div>
    </div>
  );
}

export default GestionRestaurantes;
