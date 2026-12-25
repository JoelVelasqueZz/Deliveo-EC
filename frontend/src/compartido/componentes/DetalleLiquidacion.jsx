import { useState, useEffect } from 'react';
import { dinero, fechaCorta, fechaYHora, mensajeDe } from '../utilidades/formato';

// "2026-12-21" es un día, no un instante
const deDia = (fecha) => fechaCorta(`${fecha}T12:00:00-05:00`);
export const semanaDe = (s) => `${deDia(s.week_start)} al ${deDia(s.week_end)}`;

/** Cómo se llega de lo vendido a lo que se deposita. Sirve para una liquidación y para la semana abierta. Al administrador le habla del restaurante. */
export function CuentaRestaurante({ cuenta: c, deAdmin }) {
  const fila = (texto, valor, resta) => <div><dt>{texto}</dt><dd>{resta && Number(valor) > 0 ? '−' : ''}{dinero(valor)}</dd></div>;
  return (
    <dl className="filas cuenta">
      {fila(`Productos (${c.orders_count} ${c.orders_count === 1 ? 'pedido' : 'pedidos'})`, c.sales)}
      {Number(c.discounts) > 0 && fila(deAdmin ? 'Sus cupones' : 'Tus cupones', c.discounts, true)}
      {fila('IVA cobrado', c.tax)}
      {fila('Comisión de la plataforma', c.commission, true)}
      {Number(c.courier_cost) > 0 && fila(deAdmin ? 'Envíos gratis que ofreció' : 'Envíos gratis que ofreciste', c.courier_cost, true)}
      {Number(c.cash_collected) > 0 && (
        <>
          <div><dt><strong>{deAdmin ? 'Le corresponde' : 'Te corresponde'}</strong></dt><dd><strong>{dinero(c.payout)}</strong></dd></div>
          {fila(deAdmin ? 'Efectivo que ya cobró en retiros' : 'Efectivo que ya cobraste en retiros', c.cash_collected, true)}
        </>
      )}
      <div className="total"><dt>{Number(c.amount) < 0 ? (deAdmin ? 'Debe a la plataforma' : 'Debes a la plataforma') : (deAdmin ? 'Recibe de la plataforma' : 'Recibes de la plataforma')}</dt><dd>{dinero(Math.abs(c.amount))}</dd></div>
    </dl>
  );
}

/** Los pedidos de una liquidación. "cargar" devuelve { settlement, orders } y no debe cambiar entre dibujos. */
export function DetalleLiquidacion({ id, cargar, deAdmin }) {
  const [detalle, setDetalle] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    cargar(id).then(setDetalle).catch((err) => setError(mensajeDe(err, 'No se pudo cargar el detalle')));
  }, [id, cargar]);

  if (!detalle) return <p className="form-hint">{error || 'Cargando...'}</p>;
  return (
    <>
      <CuentaRestaurante cuenta={detalle.settlement} deAdmin={deAdmin} />
      <div className="table-container">
        <table className="data-table apilable">
          <thead><tr><th>Pedido</th><th className="numero">Productos</th><th className="numero">IVA</th><th className="numero">Comisión</th><th className="numero">Para el restaurante</th></tr></thead>
          <tbody>
            {detalle.orders.map((o) => (
              <tr key={o.id}>
                <td className="todo"><strong>#{o.id.slice(0, 8).toUpperCase()}</strong><small>{fechaYHora(o.delivered_at)}{o.fulfillment === 'pickup' && ', retiro en el local'}</small></td>
                <td className="numero" data-l="Productos">{dinero(o.subtotal)}</td><td className="numero" data-l="IVA">{dinero(o.tax)}</td><td className="numero" data-l="Comisión">{dinero(o.commission_amount)}<small>{+(o.commission_rate * 100).toFixed(2)} %</small></td><td className="numero" data-l="Para el restaurante">{dinero(o.restaurant_payout)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
