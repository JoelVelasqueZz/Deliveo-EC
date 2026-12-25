import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { adminService } from '../api/administracion';
import { orderService } from '../../pedidos/api/pedidos';
import Dialogo from '../../compartido/componentes/Dialogo';
import FotoPrivada from '../../compartido/componentes/FotoPrivada';
import { PROBLEMAS, RECLAMO } from '../../pedidos/utilidades/reclamo';
import { dinero, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import '../../compartido/estilos/paneles.css';

function Reclamos() {
  const [estado, setEstado] = useState('open');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [decision, setDecision] = useState(null); // { reclamo, approve, amount, resolution, error }
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setDatos(await adminService.getIssues({ status: estado || undefined, page: pagina }));
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeDe(error, 'No se pudieron cargar los reclamos') });
    }
  }, [estado, pagina]);
  useEffect(() => { cargar(); }, [cargar]);

  const resolver = async () => {
    setOcupado(true);
    try {
      const { reclamo, approve, amount, resolution } = decision;
      const { message } = await adminService.resolveIssue(reclamo.id, { approve, resolution: resolution || null, ...(approve && { amount: Number(amount) }) });
      setAviso({ tipo: 'success', texto: message });
      setDecision(null);
      await cargar();
    } catch (error) {
      setDecision({ ...decision, error: mensajeDe(error, 'No se pudo guardar') });
      await cargar();
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="panel-page">
      <div className="container container-6xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">📣 Reclamos</h1>
            <p className="text-lg text-muted">Se compensan con un cupón que paga la plataforma</p>
          </div>
          <Link to="/admin/dashboard" className="btn btn-secondary">← Volver al Dashboard</Link>
        </div>
        {aviso && <div className={`alert alert-${aviso.tipo}`} role="status"><span>{aviso.tipo === 'error' ? '⚠️' : '✅'}</span><p>{aviso.texto}</p></div>}

        <section className="panel-card">
          <div className="panel-row">
            <h2>{datos ? `${datos.total} ${datos.total === 1 ? 'reclamo' : 'reclamos'}` : 'Cargando...'}</h2>
            <select className="filter-select" aria-label="Estado" value={estado} onChange={(e) => { setPagina(1); setEstado(e.target.value); }}>
              <option value="open">En revisión</option>
              <option value="approved">Aprobados</option>
              <option value="rejected">Rechazados</option>
              <option value="">Todos</option>
            </select>
          </div>
          {datos?.issues.length === 0 && <p className="form-hint">No hay reclamos {estado === 'open' ? 'por revisar' : 'en esta lista'}.</p>}
          {datos?.issues.map((r) => (
            <article key={r.id} className="settlement">
              <div className="panel-row">
                <strong>{PROBLEMAS[r.type]}</strong>
                <span className={`badge ${RECLAMO[r.status].clase}`}>{RECLAMO[r.status].texto}</span>
              </div>
              <p className="form-hint">
                <Link to={`/orders/${r.order_id}`}>Pedido #{r.order_id.slice(0, 8).toUpperCase()}</Link> · {r.restaurant_name} · {dinero(r.order_total)} · entregado el {fechaYHora(r.delivered_at)}
              </p>
              <p className="form-hint">{r.customer_name ? `${r.customer_name}, ${r.customer_email}` : 'Cuenta eliminada'} · reclamó el {fechaYHora(r.created_at)}</p>
              <p className="form-hint">Pidió: {r.order_items}</p>
              <p className="issue-text">{r.description}</p>
              {r.has_photo && <FotoPrivada leer={() => orderService.getIssuePhoto(r.order_id)} texto="Foto del reclamo" />}
              {r.resolution && <div className="review-reply"><strong>Respuesta</strong><p>{r.resolution}</p></div>}
              {r.coupon_code && <p className="form-hint">🎁 Cupón <strong>{r.coupon_code}</strong> de {dinero(r.coupon_amount)}</p>}
              {r.status === 'open' && (
                <div className="settlement-actions issue-actions">
                  <button className="btn btn-success btn-sm" disabled={!r.user_id} onClick={() => setDecision({ reclamo: r, approve: true, amount: '', resolution: '' })}>Aprobar con un cupón</button>
                  <button className="btn btn-danger btn-sm" onClick={() => setDecision({ reclamo: r, approve: false, resolution: '' })}>Rechazar</button>
                </div>
              )}
            </article>
          ))}
          {datos?.pages > 1 && (
            <div className="panel-pages">
              <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>← Anterior</button>
              <span>Página {pagina} de {datos.pages}</span>
              <button className="btn btn-outline btn-sm" disabled={pagina >= datos.pages} onClick={() => setPagina(pagina + 1)}>Siguiente →</button>
            </div>
          )}
        </section>
      </div>

      {decision && (
        <Dialogo titulo={decision.approve ? 'Aprobar el reclamo' : 'Rechazar el reclamo'} confirmar={decision.approve ? 'Aprobar y dar el cupón' : 'Rechazar'} peligro={!decision.approve}
          ocupado={ocupado} error={decision.error} onCerrar={() => setDecision(null)} onEnviar={resolver}>
          {decision.approve && (
            <div className="form-group">
              <label className="form-label" htmlFor="issue-amount">Valor del cupón ($) *</label>
              <input id="issue-amount" type="number" className="form-input" min="0.01" max={decision.reclamo.order_total} step="0.01" required value={decision.amount} onChange={(e) => setDecision({ ...decision, amount: e.target.value })} />
              <p className="form-hint">Hasta {dinero(decision.reclamo.order_total)}, lo que costó el pedido. Descuenta de los productos, no del IVA ni del envío. Solo lo podrá usar este cliente, una vez y en 60 días.</p>
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="issue-resolution">{decision.approve ? 'Mensaje para el cliente (opcional)' : 'Motivo, lo leerá el cliente *'}</label>
            <textarea id="issue-resolution" className="form-input" rows="3" maxLength="500" required={!decision.approve} value={decision.resolution} onChange={(e) => setDecision({ ...decision, resolution: e.target.value })} />
          </div>
        </Dialogo>
      )}
    </div>
  );
}

export default Reclamos;
