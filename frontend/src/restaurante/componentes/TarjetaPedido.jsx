import EntradaPin from '../../pedidos/componentes/EntradaPin';
import Comanda, { Nota, Platos } from '../../compartido/componentes/Comanda';
import Icono from '../../compartido/componentes/Icono';
import { estadoPedido, esRetiro, QUIEN_CANCELO } from '../../pedidos/utilidades/estado-pedido';
import { dinero, diaYHora, fechaYHora, hora } from '../../compartido/utilidades/formato';

const PARA_ACEPTAR = 10 * 60 * 1000;
const TONOS = { placed: 'nueva', confirmed: 'nueva', preparing: 'activa', ready: 'lista', delivering: 'lista' };

/** Un pedido como lo ve el restaurante. "ahora" se actualiza cada segundo para la cuenta atrás. */
function TarjetaPedido({ order: o, ahora, ocupado, onAceptar, onRechazar, onListo, onEntregar }) {
  const nuevo = o.status === 'placed' || o.status === 'confirmed';
  const queda = o.status === 'placed' ? Math.max(0, new Date(o.placed_at).getTime() + PARA_ACEPTAR - ahora) : null;
  const estado = estadoPedido(o.status);
  const cuenta = queda !== null && `${Math.floor(queda / 60000)}:${String(Math.floor(queda / 1000) % 60).padStart(2, '0')}`;
  const tarde = o.status === 'preparing' && o.estimated_ready_at && new Date(o.estimated_ready_at) < ahora;

  let lado = <span className={`badge ${estado.clase}`}>{estado.texto}</span>;
  if (cuenta) lado = <span className={`cocina-cuenta ${queda < 180000 ? 'urgente' : ''}`}><strong>{cuenta}</strong><small>para responder</small></span>;
  else if (o.status === 'preparing' && o.estimated_ready_at) lado = <span className={`cocina-cuenta ${tarde ? 'urgente' : ''}`}><strong>{hora(o.estimated_ready_at)}</strong><small>{tarde ? 'va tarde' : 'hora de salida'}</small></span>;

  return (
    <Comanda order={o} tono={TONOS[o.status]} avance={false} lado={lado}
      sub={<><strong>{o.customer_name}</strong><br />{esRetiro(o) ? 'Retira en el local' : 'A domicilio'}, pedido a las {hora(o.placed_at ?? o.created_at)}</>}
      pie={(
        <>
          {nuevo && (
            <>
              <button className="btn btn-primary cocina-aceptar" disabled={ocupado || queda === 0} onClick={() => onAceptar(o)}>Aceptar</button>
              <button className="btn btn-danger-suave" disabled={ocupado} onClick={() => onRechazar(o)}>Rechazar</button>
            </>
          )}
          {o.status === 'preparing' && <button className="btn btn-primary" disabled={ocupado} onClick={() => onListo(o)}>Marcar listo</button>}
          {o.status === 'ready' && esRetiro(o) && (
            <div className="cocina-entrega">
              <p className="form-hint">Pide el PIN al cliente cuando venga a retirarlo.</p>
              <EntradaPin bloqueado={o.pin_blocked} ocupado={ocupado} onConfirmar={(pin) => onEntregar(o, pin)} />
            </div>
          )}
          {o.status === 'ready' && !esRetiro(o) && <p className="cocina-quien"><Icono nombre="moto" /> {o.courier_name ? `Lo recoge ${o.courier_name}` : 'Buscando repartidor...'}</p>}
          {o.status === 'delivering' && <p className="cocina-quien"><Icono nombre="moto" /> Lo lleva {o.courier_name ?? 'el repartidor'}</p>}
          {o.status === 'delivered' && <p className="form-hint">Entregado el {fechaYHora(o.delivered_at)}</p>}
        </>
      )}>
      {o.scheduled_for && <Nota icono="calendario">Programado para {diaYHora(o.scheduled_for)}</Nota>}
      <Platos items={o.items} />
      {o.special_instructions && <Nota>{o.special_instructions}</Nota>}
      {o.status === 'cancelled' && <p className="form-hint">Lo canceló {QUIEN_CANCELO[o.cancelled_by] ?? 'el sistema'}{o.cancel_reason && `: ${o.cancel_reason}`}</p>}
      {o.collect_amount && !['delivered', 'cancelled'].includes(o.status) && <Nota icono="efectivo">Cobra {dinero(o.collect_amount)} en efectivo al entregarlo</Nota>}
      {o.status !== 'cancelled' && <p className="cocina-dinero">
        {o.restaurant_payout !== null ? <>Recibes <strong>{dinero(o.restaurant_payout)}</strong> <small>Productos {dinero(o.subtotal)}, comisión {dinero(o.commission_amount)}</small></> : <>Productos <strong>{dinero(o.subtotal)}</strong></>}
      </p>}
    </Comanda>
  );
}

export default TarjetaPedido;
