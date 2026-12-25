import { useState, useEffect, useCallback } from 'react';
import { adminService } from '../api/administracion';
import ModalConfirmacion from '../../compartido/componentes/ModalConfirmacion';
import { DetalleLiquidacion, semanaDe } from '../../compartido/componentes/DetalleLiquidacion';
import { avisar } from '../../compartido/utilidades/avisos';
import { dinero, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';

/** Lo que la plataforma debe a los restaurantes y lo que los repartidores deben a la plataforma. */
function Liquidaciones() {
  const [vista, setVista] = useState('restaurantes');
  const [estado, setEstado] = useState('pending');
  const [pagina, setPagina] = useState(1);
  const [semanas, setSemanas] = useState(null);
  const [repartidores, setRepartidores] = useState(null);
  const [abierta, setAbierta] = useState(null);
  const [confirmar, setConfirmar] = useState(null); // { titulo, texto, boton, accion }
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([adminService.getSettlements({ status: estado || undefined, page: pagina }), adminService.getCourierCash()]);
      if (pagina > 1 && pagina > s.pages) { setPagina(Math.max(1, s.pages)); return; } // se saldó lo que quedaba en la última
      setSemanas(s);
      setRepartidores(r.couriers);
      setAviso('');
    } catch (error) {
      setAviso(mensajeDe(error, 'No se pudieron cargar las liquidaciones'));
    }
  }, [estado, pagina]);
  useEffect(() => { cargar(); }, [cargar]);

  const hacer = async () => {
    setOcupado(true);
    try {
      avisar((await confirmar.accion()).message, 'bien');
    } catch (error) {
      avisar(mensajeDe(error, 'No se pudo guardar'));
    } finally {
      setConfirmar(null);
      setOcupado(false);
      await cargar();
    }
  };

  const saldar = (s) => setConfirmar({
    titulo: `¿Saldar la semana de ${s.restaurant_name}?`, boton: 'Marcar como saldada', accion: () => adminService.paySettlement(s.id),
    texto: Number(s.amount) < 0
      ? `${s.restaurant_name} cobró en efectivo más de lo que le corresponde: confirma que ya entregó ${dinero(-s.amount)}.`
      : `Confirma que ya se le pagaron ${dinero(s.amount)} por la semana del ${semanaDe(s)}. No se puede deshacer.`
  });
  // Se manda la lista que está a la vista: si entra otro pedido mientras tanto, queda pendiente
  const recibir = (r) => setConfirmar({
    titulo: `¿Recibiste el efectivo de ${r.name}?`, boton: 'Marcar como recibido', accion: () => adminService.receiveCourierCash(r.id, r.orders.map((o) => o.id)),
    texto: `${dinero(r.owed)} por ${r.orders.length} ${r.orders.length === 1 ? 'pedido' : 'pedidos'}. No se puede deshacer.`
  });

  const ver = (id) => <button className="btn btn-outline btn-sm" aria-expanded={abierta === id} onClick={() => setAbierta(abierta === id ? null : id)}>{abierta === id ? 'Ocultar' : 'Ver detalle'}</button>;

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Liquidaciones</h1>
          <p>Lo que se debe a los restaurantes y el efectivo de los repartidores</p>
        </div>
      </header>
      {aviso && <Mensaje tipo="error">{aviso}</Mensaje>}

      <div className="pestanas" role="tablist">
        {[['restaurantes', 'Restaurantes'], ['repartidores', 'Efectivo de repartidores']].map(([valor, texto]) => (
          <button key={valor} role="tab" aria-selected={vista === valor} className={vista === valor ? 'active' : ''} onClick={() => setVista(valor)}>{texto}</button>
        ))}
      </div>

      {vista === 'restaurantes' && (
        <section className="panel-card">
          <div className="panel-titulo">
            <h2>Semanas cerradas</h2>
            <select className="form-input" aria-label="Estado" value={estado} onChange={(e) => { setPagina(1); setEstado(e.target.value); }}>
              <option value="pending">Por saldar</option>
              <option value="paid">Saldadas</option>
              <option value="">Todas</option>
            </select>
          </div>
          <p className="form-hint">De lunes a domingo, según el día de entrega. Se cierran solas el lunes.</p>
          {semanas?.settlements.length === 0 && <p className="panel-vacio">No hay liquidaciones {estado === 'pending' ? 'por saldar' : 'todavía'}.</p>}
          <div className="panel-lista">
            {semanas?.settlements.map((s) => (
              <div key={s.id}>
                <div className="panel-row">
                  <div><strong>{s.restaurant_name}</strong><small>{semanaDe(s)}</small><small>{s.orders_count} {s.orders_count === 1 ? 'pedido' : 'pedidos'}, comisión {dinero(s.commission)}</small></div>
                  <strong className="panel-monto">{Number(s.amount) < 0 ? `Debe ${dinero(-s.amount)}` : dinero(s.amount)}</strong>
                  <span className="panel-acciones">
                    {ver(s.id)}
                    {s.status === 'paid' ? <span className="badge badge-success">Saldada</span> : <button className="btn btn-primary btn-sm" onClick={() => saldar(s)}>Marcar como saldada</button>}
                  </span>
                </div>
                {abierta === s.id && <DetalleLiquidacion id={s.id} cargar={adminService.getSettlement} deAdmin />}
              </div>
            ))}
          </div>
          {semanas?.pages > 1 && (
            <nav className="paginas" aria-label="Páginas">
              <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}><Icono nombre="atras" /> Más recientes</button>
              <span>Página {pagina} de {semanas.pages}</span>
              <button className="btn btn-outline btn-sm" disabled={pagina >= semanas.pages} onClick={() => setPagina(pagina + 1)}>Anteriores <Icono nombre="adelante" /></button>
            </nav>
          )}
        </section>
      )}

      {vista === 'repartidores' && (
        <section className="panel-card">
          <h2>Efectivo por recibir</h2>
          <p className="form-hint">Lo que cada repartidor cobró en efectivo, menos su envío y su propina.</p>
          {repartidores?.length === 0 && <p className="panel-vacio">Ningún repartidor ha cobrado en efectivo todavía.</p>}
          <div className="panel-lista">
            {repartidores?.map((r) => (
              <div key={r.id}>
                <div className="panel-row">
                  <div><strong>{r.name}</strong><small>{r.orders.length === 0 ? 'Al día' : `${r.orders.length} ${r.orders.length === 1 ? 'pedido' : 'pedidos'} por entregar`}{r.phone && `, tel. ${r.phone}`}</small></div>
                  <strong className="panel-monto">{dinero(r.owed)}</strong>
                  <span className="panel-acciones">
                    {ver(r.id)}
                    {r.orders.length > 0 && <button className="btn btn-primary btn-sm" onClick={() => recibir(r)}>Marcar como recibido</button>}
                  </span>
                </div>
                {abierta === r.id && (
                  <div className="table-container">
                    <table className="data-table apilable">
                      <thead><tr><th>Pedido</th><th className="numero">Cobró</th><th className="numero">Es suyo</th><th className="numero">Por entregar</th></tr></thead>
                      <tbody>
                        {r.orders.map((o) => <tr key={o.id}><td className="todo"><strong>#{o.id.slice(0, 8).toUpperCase()}</strong><small>{o.restaurant_name}, {fechaYHora(o.delivered_at)}</small></td><td className="numero" data-l="Cobró">{dinero(o.collected)}</td><td className="numero" data-l="Es suyo">{dinero(o.kept)}</td><td className="numero" data-l="Por entregar"><strong>{dinero(o.owed)}</strong></td></tr>)}
                        {r.receipts.map((x) => <tr key={x.id}><td colSpan="3" className="todo">Recibido<small>{fechaYHora(x.created_at)}, {x.orders_count} {x.orders_count === 1 ? 'pedido' : 'pedidos'}</small></td><td className="numero">{dinero(x.amount)}</td></tr>)}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {confirmar && (
        <ModalConfirmacion titulo={confirmar.titulo} confirmar={confirmar.boton} ocupado={ocupado} onConfirmar={hacer} onCancelar={() => setConfirmar(null)}>
          <p>{confirmar.texto}</p>
        </ModalConfirmacion>
      )}
    </div>
  );
}

export default Liquidaciones;
