import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { adminService } from '../api/administracion';
import { orderService } from '../../pedidos/api/pedidos';
import Dialogo from '../../compartido/componentes/Dialogo';
import FotoPrivada from '../../compartido/componentes/FotoPrivada';
import { PROBLEMAS, RECLAMO } from '../../pedidos/utilidades/reclamo';
import { avisar } from '../../compartido/utilidades/avisos';
import { dinero, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';

function Reclamos() {
  const [estado, setEstado] = useState('open');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [aviso, setAviso] = useState('');
  const [decision, setDecision] = useState(null); // { reclamo, approve, amount, resolution, error }
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const leidos = await adminService.getIssues({ status: estado || undefined, page: pagina });
      if (pagina > 1 && pagina > leidos.pages) { setPagina(Math.max(1, leidos.pages)); return; } // se resolvió lo que quedaba en la última
      setDatos(leidos);
      setAviso('');
    } catch (error) {
      setAviso(mensajeDe(error, 'No se pudieron cargar los reclamos'));
    }
  }, [estado, pagina]);
  useEffect(() => { cargar(); }, [cargar]);

  const resolver = async () => {
    setOcupado(true);
    try {
      const { reclamo, approve, amount, resolution } = decision;
      const { message } = await adminService.resolveIssue(reclamo.id, { approve, resolution: resolution || null, ...(approve && { amount: Number(amount) }) });
      avisar(message, 'bien');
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
      <header className="panel-cabeza">
        <div>
          <h1>Reclamos</h1>
          <p>{datos ? `${datos.total} ${datos.total === 1 ? 'reclamo' : 'reclamos'}. ` : ''}Se compensan con un cupón que paga la plataforma</p>
        </div>
        <select className="form-input reclamos-estado" aria-label="Estado" value={estado} onChange={(e) => { setPagina(1); setEstado(e.target.value); }}>
          <option value="open">En revisión</option>
          <option value="approved">Aprobados</option>
          <option value="rejected">Rechazados</option>
          <option value="">Todos</option>
        </select>
      </header>
      {aviso && <Mensaje tipo="error">{aviso}</Mensaje>}
      {!datos && !aviso && <Cargando />}
      {datos?.issues.length === 0 && <Vacio icono="listo" titulo={estado === 'open' ? 'Nada por revisar' : 'No hay reclamos en esta lista'} />}

      <div className="reclamos">
        {datos?.issues.map((r) => (
          <article key={r.id} className="panel-card">
            <div className="panel-titulo">
              <h2>{PROBLEMAS[r.type]}</h2>
              <span className={`badge ${RECLAMO[r.status].clase}`}>{RECLAMO[r.status].texto}</span>
            </div>
            <blockquote>{r.description}</blockquote>
            {r.has_photo && <FotoPrivada leer={() => orderService.getIssuePhoto(r.order_id)} texto="Foto del reclamo" />}
            <dl className="reclamos-datos">
              <div><dt>Pedido</dt><dd><Link to={`/orders/${r.order_id}`}>#{r.order_id.slice(0, 8).toUpperCase()}</Link>, {dinero(r.order_total)}</dd></div>
              <div><dt>Restaurante</dt><dd>{r.restaurant_name}</dd></div>
              <div><dt>Cliente</dt><dd>{r.customer_name ? <>{r.customer_name}<small>{r.customer_email}</small></> : 'Cuenta eliminada'}</dd></div>
              <div><dt>Entregado</dt><dd>{fechaYHora(r.delivered_at)}<small>Reclamó el {fechaYHora(r.created_at)}</small></dd></div>
              <div className="todo"><dt>Pidió</dt><dd>{r.order_items}</dd></div>
            </dl>
            {r.resolution && <div className="review-reply"><strong>Respuesta</strong><p>{r.resolution}</p></div>}
            {r.coupon_code && <p className="form-hint">Recibió el cupón <strong>{r.coupon_code}</strong> de {dinero(r.coupon_amount)}</p>}
            {r.status === 'open' && (
              <div className="panel-acciones">
                <button className="btn btn-primary" disabled={!r.user_id} onClick={() => setDecision({ reclamo: r, approve: true, amount: '', resolution: '' })}>Aprobar con un cupón</button>
                <button className="btn btn-danger-suave" onClick={() => setDecision({ reclamo: r, approve: false, resolution: '' })}>Rechazar</button>
              </div>
            )}
          </article>
        ))}
      </div>
      {datos?.pages > 1 && (
        <nav className="paginas" aria-label="Páginas">
          <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}><Icono nombre="atras" /> Anterior</button>
          <span>Página {pagina} de {datos.pages}</span>
          <button className="btn btn-outline btn-sm" disabled={pagina >= datos.pages} onClick={() => setPagina(pagina + 1)}>Siguiente <Icono nombre="adelante" /></button>
        </nav>
      )}

      {decision && (
        <Dialogo titulo={decision.approve ? 'Aprobar el reclamo' : 'Rechazar el reclamo'} confirmar={decision.approve ? 'Aprobar y dar el cupón' : 'Rechazar'} peligro={!decision.approve}
          ocupado={ocupado} error={decision.error} onCerrar={() => setDecision(null)} onEnviar={resolver}>
          {decision.approve && (
            <div className="form-group">
              <label className="form-label" htmlFor="issue-amount">Valor del cupón ($)</label>
              <input id="issue-amount" type="number" className="form-input" min="0.01" max={decision.reclamo.order_total} step="0.01" required value={decision.amount} onChange={(e) => setDecision({ ...decision, amount: e.target.value })} />
              <p className="form-hint">Hasta {dinero(decision.reclamo.order_total)}, lo que costó el pedido. Descuenta de los productos, no del IVA ni del envío. Solo lo podrá usar este cliente, una vez y en 60 días.</p>
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="issue-resolution">{decision.approve ? 'Mensaje para el cliente (opcional)' : 'Motivo, lo leerá el cliente'}</label>
            <textarea id="issue-resolution" className="form-input" rows="3" maxLength="500" required={!decision.approve} value={decision.resolution} onChange={(e) => setDecision({ ...decision, resolution: e.target.value })} />
          </div>
        </Dialogo>
      )}
    </div>
  );
}

export default Reclamos;
