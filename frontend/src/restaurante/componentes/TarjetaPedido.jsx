import EntradaPin from '../../pedidos/componentes/EntradaPin';
import { estadoPedido, esRetiro, numeroDe, QUIEN_CANCELO } from '../../pedidos/utilidades/estado-pedido';
import { dinero, diaYHora, fechaYHora, hora } from '../../compartido/utilidades/formato';

const PARA_ACEPTAR = 10 * 60 * 1000;

/** Un pedido como lo ve el restaurante. "ahora" se actualiza cada segundo para la cuenta atrás. */
function TarjetaPedido({ order: o, ahora, ocupado, onAceptar, onRechazar, onListo, onEntregar }) {
  const nuevo = o.status === 'placed' || o.status === 'confirmed';
  const queda = o.status === 'placed' ? Math.max(0, new Date(o.placed_at).getTime() + PARA_ACEPTAR - ahora) : null;
  const estado = estadoPedido(o.status);
  const cuenta = queda !== null && `${Math.floor(queda / 60000)}:${String(Math.floor(queda / 1000) % 60).padStart(2, '0')}`;

  return (
    <article className={`kitchen-card ${nuevo ? 'new' : ''}`}>
      <header>
        <div>
          <h3>{numeroDe(o)} · {o.customer_name}</h3>
          <p>{esRetiro(o) ? '🏪 Retira en el local' : '🛵 A domicilio'} · {hora(o.placed_at ?? o.created_at)}</p>
        </div>
        {cuenta ? <span className={`order-countdown ${queda < 180000 ? 'urgent' : ''}`} title="Tiempo para responder">{cuenta}</span>
          : <span className={`badge ${estado.clase}`}>{estado.emoji} {estado.texto}</span>}
      </header>

      {o.scheduled_for && <p className="kitchen-note">🗓️ Programado para {diaYHora(o.scheduled_for)}</p>}

      <ul className="kitchen-items">
        {o.items.map((item, i) => (
          <li key={i}><strong>{item.quantity}×</strong> <span>{item.name}{item.extras.length > 0 && <small>+ {item.extras.join(', ')}</small>}</span></li>
        ))}
      </ul>
      {o.special_instructions && <p className="kitchen-note">📝 {o.special_instructions}</p>}
      {o.status === 'cancelled' && <p className="kitchen-note">❌ Lo canceló {QUIEN_CANCELO[o.cancelled_by] ?? 'el sistema'}{o.cancel_reason && `: ${o.cancel_reason}`}</p>}

      <p className="kitchen-money">
        {o.restaurant_payout !== null ? <>Recibes <strong>{dinero(o.restaurant_payout)}</strong> <small>(productos {dinero(o.subtotal)}, comisión {dinero(o.commission_amount)})</small></> : <>Productos <strong>{dinero(o.subtotal)}</strong></>}
      </p>
      {o.collect_amount && !['delivered', 'cancelled'].includes(o.status) && <p className="kitchen-note">💵 Cobra {dinero(o.collect_amount)} en efectivo al entregarlo</p>}

      {nuevo && (
        <footer>
          <button className="btn btn-success" disabled={ocupado || queda === 0} onClick={() => onAceptar(o)}>✅ Aceptar</button>
          <button className="btn btn-danger" disabled={ocupado} onClick={() => onRechazar(o)}>Rechazar</button>
        </footer>
      )}
      {o.status === 'preparing' && (
        <footer>
          {o.estimated_ready_at && <span className={new Date(o.estimated_ready_at) < ahora ? 'kitchen-late' : 'kitchen-time'}>⏱️ Para las {hora(o.estimated_ready_at)}</span>}
          <button className="btn btn-primary" disabled={ocupado} onClick={() => onListo(o)}>📦 Marcar listo</button>
        </footer>
      )}
      {o.status === 'ready' && esRetiro(o) && (
        <>
          <p className="form-hint">Pide el PIN al cliente cuando venga a retirarlo.</p>
          <EntradaPin bloqueado={o.pin_blocked} ocupado={ocupado} onConfirmar={(pin) => onEntregar(o, pin)} />
        </>
      )}
      {o.status === 'ready' && !esRetiro(o) && <p className="form-hint">{o.courier_name ? `🚚 Lo recoge ${o.courier_name}` : 'Buscando repartidor...'}</p>}
      {o.status === 'delivering' && <p className="form-hint">🚚 Lo lleva {o.courier_name ?? 'el repartidor'}</p>}
      {o.status === 'delivered' && <p className="form-hint">Entregado el {fechaYHora(o.delivered_at)}</p>}
    </article>
  );
}

export default TarjetaPedido;
