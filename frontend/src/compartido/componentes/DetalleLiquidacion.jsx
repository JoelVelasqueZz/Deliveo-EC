import { useState, useEffect } from 'react';
import { dinero, fechaCorta, fechaYHora, mensajeDe } from '../utilidades/formato';

// "2026-12-21" es un día, no un instante
const deDia = (fecha) => fechaCorta(`${fecha}T12:00:00-05:00`);
export const semanaDe = (s) => `${deDia(s.week_start)} al ${deDia(s.week_end)}`;

/** Cómo se llega de lo vendido a lo que se deposita. Sirve para una liquidación y para la semana abierta. */
export function CuentaRestaurante({ cuenta: c }) {
  const fila = (texto, valor, resta) => <tr><td>{texto}</td><td>{resta && Number(valor) > 0 ? '−' : ''}{dinero(valor)}</td></tr>;
  return (
    <div className="panel-table">
      <table>
        <tbody>
          {fila(`Productos (${c.orders_count} ${c.orders_count === 1 ? 'pedido' : 'pedidos'})`, c.sales)}
          {Number(c.discounts) > 0 && fila('Tus cupones', c.discounts, true)}
          {fila('IVA cobrado', c.tax)}
          {fila('Comisión de la plataforma', c.commission, true)}
          {Number(c.courier_cost) > 0 && fila('Envíos gratis que ofreciste', c.courier_cost, true)}
          {Number(c.cash_collected) > 0 && (
            <>
              <tr><td><strong>Te corresponde</strong></td><td><strong>{dinero(c.payout)}</strong></td></tr>
              {fila('Efectivo que ya cobraste en retiros', c.cash_collected, true)}
            </>
          )}
        </tbody>
        <tfoot><tr><td>{Number(c.amount) < 0 ? 'Debes a la plataforma' : 'Recibes de la plataforma'}</td><td>{dinero(Math.abs(c.amount))}</td></tr></tfoot>
      </table>
    </div>
  );
}

/** Los pedidos de una liquidación. "cargar" devuelve { settlement, orders } y no debe cambiar entre dibujos. */
export function DetalleLiquidacion({ id, cargar }) {
  const [detalle, setDetalle] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    cargar(id).then(setDetalle).catch((err) => setError(mensajeDe(err, 'No se pudo cargar el detalle')));
  }, [id, cargar]);

  if (!detalle) return <p className="form-hint">{error || 'Cargando...'}</p>;
  return (
    <>
      <CuentaRestaurante cuenta={detalle.settlement} />
      <div className="panel-table">
        <table>
          <thead><tr><th>Pedido</th><th>Productos</th><th>IVA</th><th>Comisión</th><th>Para el restaurante</th></tr></thead>
          <tbody>
            {detalle.orders.map((o) => (
              <tr key={o.id}>
                <td>#{o.id.slice(0, 8).toUpperCase()}<small>{fechaYHora(o.delivered_at)}{o.fulfillment === 'pickup' && ' · retiro'}</small></td>
                <td>{dinero(o.subtotal)}</td><td>{dinero(o.tax)}</td><td>{dinero(o.commission_amount)}<small>{+(o.commission_rate * 100).toFixed(2)} %</small></td><td>{dinero(o.restaurant_payout)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
