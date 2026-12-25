import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { adminService } from '../api/administracion';
import ModalConfirmacion from '../../compartido/componentes/ModalConfirmacion';
import { DetalleLiquidacion, semanaDe } from '../../compartido/componentes/DetalleLiquidacion';
import { dinero, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import '../../compartido/estilos/paneles.css';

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
  const [aviso, setAviso] = useState(null); // { tipo, texto }

  const cargar = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([adminService.getSettlements({ status: estado || undefined, page: pagina }), adminService.getCourierCash()]);
      setSemanas(s);
      setRepartidores(r.couriers);
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeDe(error, 'No se pudieron cargar las liquidaciones') });
    }
  }, [estado, pagina]);
  useEffect(() => { cargar(); }, [cargar]);

  const hacer = async () => {
    setOcupado(true);
    try {
      setAviso({ tipo: 'success', texto: (await confirmar.accion()).message });
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeDe(error, 'No se pudo guardar') });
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

  return (
    <div className="panel-page">
      <div className="container container-6xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">🧾 Liquidaciones</h1>
            <p className="text-lg text-muted">Lo que se debe a los restaurantes y el efectivo de los repartidores</p>
          </div>
          <Link to="/admin/dashboard" className="btn btn-secondary">← Volver al Dashboard</Link>
        </div>
        {aviso && <div className={`alert alert-${aviso.tipo}`} role="status"><span>{aviso.tipo === 'error' ? '⚠️' : '✅'}</span><p>{aviso.texto}</p></div>}

        <div className="panel-tabs" role="tablist">
          {[['restaurantes', '🏪 Restaurantes'], ['repartidores', '🚚 Efectivo de repartidores']].map(([valor, texto]) => (
            <button key={valor} role="tab" aria-selected={vista === valor} className={vista === valor ? 'active' : ''} onClick={() => setVista(valor)}>{texto}</button>
          ))}
        </div>

        {vista === 'restaurantes' && (
          <section className="panel-card">
            <div className="panel-row">
              <h2>Semanas cerradas</h2>
              <select className="filter-select" aria-label="Estado" value={estado} onChange={(e) => { setPagina(1); setEstado(e.target.value); }}>
                <option value="pending">Por saldar</option>
                <option value="paid">Saldadas</option>
                <option value="">Todas</option>
              </select>
            </div>
            <p className="form-hint">De lunes a domingo, según el día de entrega. Se cierran solas el lunes.</p>
            {semanas?.settlements.length === 0 && <p className="form-hint">No hay liquidaciones {estado === 'pending' ? 'por saldar' : 'todavía'}.</p>}
            {semanas?.settlements.map((s) => (
              <div key={s.id} className="settlement">
                <div className="panel-row">
                  <div><strong>{s.restaurant_name}</strong><p className="form-hint">{semanaDe(s)} · {s.orders_count} {s.orders_count === 1 ? 'pedido' : 'pedidos'} · comisión {dinero(s.commission)}</p></div>
                  <strong>{Number(s.amount) < 0 ? `Debe ${dinero(-s.amount)}` : dinero(s.amount)}</strong>
                  <span className="settlement-actions">
                    <button className="btn btn-outline btn-sm" aria-expanded={abierta === s.id} onClick={() => setAbierta(abierta === s.id ? null : s.id)}>{abierta === s.id ? 'Ocultar' : 'Ver detalle'}</button>
                    {s.status === 'paid' ? <span className="badge badge-success">Saldada</span> : <button className="btn btn-success btn-sm" onClick={() => saldar(s)}>Marcar como saldada</button>}
                  </span>
                </div>
                {abierta === s.id && <DetalleLiquidacion id={s.id} cargar={adminService.getSettlement} />}
              </div>
            ))}
            {semanas?.pages > 1 && (
              <div className="panel-pages">
                <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>← Más recientes</button>
                <span>Página {pagina} de {semanas.pages}</span>
                <button className="btn btn-outline btn-sm" disabled={pagina >= semanas.pages} onClick={() => setPagina(pagina + 1)}>Anteriores →</button>
              </div>
            )}
          </section>
        )}

        {vista === 'repartidores' && (
          <section className="panel-card">
            <h2>Efectivo por recibir</h2>
            <p className="form-hint">Lo que cada repartidor cobró en efectivo, menos su envío y su propina.</p>
            {repartidores?.length === 0 && <p className="form-hint">Ningún repartidor ha cobrado en efectivo todavía.</p>}
            {repartidores?.map((r) => (
              <div key={r.id} className="settlement">
                <div className="panel-row">
                  <div><strong>{r.name}</strong><p className="form-hint">{r.orders.length === 0 ? 'Al día' : `${r.orders.length} ${r.orders.length === 1 ? 'pedido' : 'pedidos'} por entregar`}{r.phone && ` · ${r.phone}`}</p></div>
                  <strong>{dinero(r.owed)}</strong>
                  <span className="settlement-actions">
                    <button className="btn btn-outline btn-sm" aria-expanded={abierta === r.id} onClick={() => setAbierta(abierta === r.id ? null : r.id)}>{abierta === r.id ? 'Ocultar' : 'Ver detalle'}</button>
                    {r.orders.length > 0 && <button className="btn btn-success btn-sm" onClick={() => recibir(r)}>Marcar como recibido</button>}
                  </span>
                </div>
                {abierta === r.id && (
                  <div className="panel-table">
                    <table>
                      <thead><tr><th>Pedido</th><th>Cobró</th><th>Es suyo</th><th>Por entregar</th></tr></thead>
                      <tbody>
                        {r.orders.map((o) => <tr key={o.id}><td>#{o.id.slice(0, 8).toUpperCase()}<small>{o.restaurant_name} · {fechaYHora(o.delivered_at)}</small></td><td>{dinero(o.collected)}</td><td>{dinero(o.kept)}</td><td><strong>{dinero(o.owed)}</strong></td></tr>)}
                        {r.receipts.map((x) => <tr key={x.id}><td>✅ Recibido<small>{fechaYHora(x.created_at)} · {x.orders_count} {x.orders_count === 1 ? 'pedido' : 'pedidos'}</small></td><td /><td /><td>{dinero(x.amount)}</td></tr>)}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
      </div>

      {confirmar && (
        <ModalConfirmacion titulo={confirmar.titulo} confirmar={confirmar.boton} ocupado={ocupado} onConfirmar={hacer} onCancelar={() => setConfirmar(null)}>
          <p>{confirmar.texto}</p>
        </ModalConfirmacion>
      )}
    </div>
  );
}

export default Liquidaciones;
