import { useState, useEffect, useCallback, useRef } from 'react';
import { miRestaurante } from '../api/restaurante';
import EstadoDelLocal from '../componentes/EstadoDelLocal';
import TarjetaPedido from '../componentes/TarjetaPedido';
import Dialogo from '../../compartido/componentes/Dialogo';
import ElegirMinutos from '../componentes/ElegirMinutos';
import { activarSonido, puedeSonar, timbre } from '../utilidades/sonido';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { numeroDe } from '../../pedidos/utilidades/estado-pedido';
import { mensajeDe } from '../../compartido/utilidades/formato';
import '../../compartido/estilos/paneles.css';
import './Restaurante.css';

const REPETIR_TIMBRE = 20000;
const MOTIVOS = ['Se nos acabó un ingrediente', 'La cocina está llena', 'Estamos por cerrar'];
const COLUMNAS = [
  { titulo: '🔔 Nuevos', estados: ['placed', 'confirmed'], vacio: 'Los pedidos nuevos aparecen aquí al instante' },
  { titulo: '👨‍🍳 En preparación', estados: ['preparing'], vacio: 'Nada en preparación' },
  { titulo: '📦 Listos y en camino', estados: ['ready', 'delivering'], vacio: 'Nada por entregar' }
];

function PedidosRestaurante() {
  const [perfil, setPerfil] = useState(null);
  const [vista, setVista] = useState('active');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [ventana, setVentana] = useState(null); // { tipo: 'aceptar' | 'rechazar', order }
  const [minutos, setMinutos] = useState('');
  const [motivo, setMotivo] = useState('');
  const [errorVentana, setErrorVentana] = useState('');
  const [ocupado, setOcupado] = useState(null);
  const [ahora, setAhora] = useState(Date.now());
  const [conSonido, setConSonido] = useState(puedeSonar());
  const conocidos = useRef(null);

  const cargar = useCallback(async () => {
    try {
      const [lista, { restaurant }] = await Promise.all([miRestaurante.getOrders(vista, pagina), miRestaurante.getProfile()]);
      setPerfil(restaurant);
      setDatos({ ...lista, vista });
      setError('');
      if (vista !== 'active') return;
      const nuevos = lista.orders.filter((o) => o.status === 'placed').map((o) => o.id);
      if (nuevos.some((id) => !conocidos.current?.includes(id))) timbre();
      conocidos.current = nuevos;
    } catch (err) {
      console.error('Error al cargar los pedidos:', err?.message);
      setError(mensajeDe(err, 'No se pudieron actualizar los pedidos. Se intentará de nuevo.'));
    }
  }, [vista, pagina]);
  useEnVivo(cargar);

  useEffect(() => {
    const cada = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(cada);
  }, []);
  // Mientras haya un pedido sin responder, el timbre se repite
  useEffect(() => {
    const cada = setInterval(() => { if (conocidos.current?.length > 0) timbre(); }, REPETIR_TIMBRE);
    return () => clearInterval(cada);
  }, []);
  // Tras el primer toque en cualquier parte de la página, el navegador ya permite sonar
  useEffect(() => {
    const activar = () => activarSonido().then(setConSonido).catch(() => {});
    document.addEventListener('pointerdown', activar, { once: true });
    return () => document.removeEventListener('pointerdown', activar);
  }, []);

  const pedidos = datos?.vista === vista ? datos.orders : null;
  const sinResponder = vista === 'active' ? (pedidos ?? []).filter((o) => o.status === 'placed').length : 0;
  useEffect(() => {
    const titulo = document.title;
    if (sinResponder > 0) document.title = `(${sinResponder}) Pedido nuevo`;
    return () => { document.title = titulo; };
  }, [sinResponder]);

  /** Hace un cambio en un pedido y vuelve a cargar. Devuelve si funcionó. */
  const hacer = async (order, accion, alFallar = setError) => {
    setOcupado(order.id);
    try {
      await accion();
      setVentana(null);
      await cargar();
      return true;
    } catch (err) {
      const texto = mensajeDe(err, 'No se pudo actualizar el pedido');
      await cargar();
      alFallar(texto);
      return false;
    } finally {
      setOcupado(null);
    }
  };
  const abrir = (tipo, order) => { setErrorVentana(''); setMotivo(''); setMinutos(String(perfil?.base_prep_minutes ?? 30)); setVentana({ tipo, order }); };

  const tarjeta = (o) => (
    <TarjetaPedido key={o.id} order={o} ahora={ahora} ocupado={ocupado === o.id}
      onAceptar={() => abrir('aceptar', o)} onRechazar={() => abrir('rechazar', o)}
      onListo={() => hacer(o, () => miRestaurante.markReady(o.id))} onEntregar={(_, pin) => hacer(o, () => miRestaurante.deliver(o.id, pin))} />
  );
  const programados = (pedidos ?? []).filter((o) => o.status === 'scheduled');

  return (
    <div className="panel-page">
      <div className="container container-7xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">📋 Pedidos</h1>
            <p className="text-lg text-muted">{perfil?.name ?? 'Tu restaurante'}</p>
          </div>
          {!conSonido && <button className="btn btn-secondary" onClick={() => activarSonido().then((si) => { setConSonido(si); timbre(); })}>🔔 Activar el sonido</button>}
        </div>

        {perfil && <EstadoDelLocal perfil={perfil} onCambio={setPerfil} />}
        {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}

        <div className="panel-tabs" role="tablist">
          {[['active', 'Activos'], ['history', 'Historial']].map(([valor, texto]) => (
            <button key={valor} role="tab" aria-selected={vista === valor} className={vista === valor ? 'active' : ''} onClick={() => { setPagina(1); setVista(valor); }}>{texto}</button>
          ))}
        </div>

        {!pedidos && !error && <p className="panel-loading">Cargando pedidos...</p>}

        {pedidos && vista === 'active' && (
          <>
            <div className="kitchen-board">
              {COLUMNAS.map(({ titulo, estados, vacio }) => {
                const suyos = pedidos.filter((o) => estados.includes(o.status));
                return (
                  <section key={titulo} className="kitchen-column">
                    <h2>{titulo} <span>{suyos.length}</span></h2>
                    {suyos.length === 0 ? <p className="kitchen-empty">{vacio}</p> : suyos.map(tarjeta)}
                  </section>
                );
              })}
            </div>
            {programados.length > 0 && (
              <section className="kitchen-column kitchen-scheduled">
                <h2>🗓️ Programados <span>{programados.length}</span></h2>
                <p className="kitchen-empty">Pasan a &quot;Nuevos&quot; una hora antes de la hora elegida</p>
                <div className="kitchen-history">{programados.map(tarjeta)}</div>
              </section>
            )}
          </>
        )}

        {pedidos && vista === 'history' && (
          <section className="kitchen-column">
            {pedidos.length === 0 ? <p className="kitchen-empty">Todavía no hay pedidos terminados</p> : <div className="kitchen-history">{pedidos.map(tarjeta)}</div>}
            {datos.pages > 1 && (
              <div className="panel-pages">
                <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>← Anterior</button>
                <span>Página {pagina} de {datos.pages}</span>
                <button className="btn btn-outline btn-sm" disabled={pagina >= datos.pages} onClick={() => setPagina(pagina + 1)}>Siguiente →</button>
              </div>
            )}
          </section>
        )}
      </div>

      {ventana?.tipo === 'aceptar' && (
        <Dialogo titulo={`Aceptar ${numeroDe(ventana.order)}`} confirmar="Aceptar pedido" ocupado={ocupado} error={errorVentana} onCerrar={() => setVentana(null)}
          onEnviar={() => hacer(ventana.order, () => miRestaurante.accept(ventana.order.id, Number(minutos)), setErrorVentana)}>
          <ElegirMinutos id="prep-minutes" etiqueta="¿En cuántos minutos estará listo?" opciones={[10, 15, 20, 30, 45, 60]} valor={minutos} onCambiar={setMinutos} min={1} max={180} />
          {perfil?.is_busy && <p className="form-hint">👩‍🍳 Con la cocina ocupada se suman {perfil.busy_minutes} minutos: el cliente verá {Number(minutos) + perfil.busy_minutes}.</p>}
          {ventana.order.scheduled_for && <p className="form-hint">🗓️ Es un pedido programado: la hora de entrega no se adelanta.</p>}
        </Dialogo>
      )}
      {ventana?.tipo === 'rechazar' && (
        <Dialogo titulo={`Rechazar ${numeroDe(ventana.order)}`} confirmar="Rechazar pedido" peligro ocupado={ocupado} error={errorVentana} onCerrar={() => setVentana(null)}
          onEnviar={() => hacer(ventana.order, () => miRestaurante.reject(ventana.order.id, motivo), setErrorVentana)}>
          <div className="form-group">
            <label className="form-label" htmlFor="reject-reason">Motivo *</label>
            <div className="minutes-options">{MOTIVOS.map((m) => <button key={m} type="button" className={`minutes-chip ${motivo === m ? 'active' : ''}`} onClick={() => setMotivo(m)}>{m}</button>)}</div>
            <input id="reject-reason" className="form-input" required maxLength={200} placeholder="El cliente lo leerá" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <p className="form-hint">El pedido se cancela y, si ya pagó, se le devuelve todo.</p>
        </Dialogo>
      )}
    </div>
  );
}

export default PedidosRestaurante;
