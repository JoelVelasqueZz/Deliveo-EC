import { useState, useCallback } from 'react';
import deliveryService from '../api/entregas';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando } from '../../compartido/componentes/Vacio';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, diaLargo, fechaYHora } from '../../compartido/utilidades/formato';
import { numeroDe } from '../../pedidos/utilidades/estado-pedido';
import './Reparto.css';

// "2026-12-24" es un día, no un instante: al mediodía de Ecuador nunca se corre a otro
const deDia = (fecha) => diaLargo(`${fecha}T12:00:00-05:00`);

function Ganancias() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      setDatos(await deliveryService.getEarnings());
      setError('');
    } catch (err) {
      console.error('Error al cargar ganancias:', err?.message);
      setError('No se pudieron cargar tus ganancias');
    }
  }, []);
  useEnVivo(cargar, (evento) => evento.type !== 'available');

  if (!datos) return error ? <div className="panel-page reparto"><Mensaje tipo="error">{error}</Mensaje></div> : <Cargando texto="Cargando tus ganancias..." />;
  const { earnings: g, days, cash, receipts, rating } = datos;

  return (
    <div className="panel-page reparto">
      <header className="panel-cabeza"><h1>Mis ganancias</h1></header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}

      <dl className="cifras">
        <div><dt>Hoy</dt><dd>{dinero(g.today)}</dd></div>
        <div><dt>Esta semana</dt><dd>{dinero(g.week)}</dd></div>
        <div><dt>Desde el inicio</dt><dd>{dinero(g.total)}</dd><dd className="cifras-pie">{g.deliveries} {g.deliveries === 1 ? 'entrega' : 'entregas'}: {dinero(g.fees)} de envíos y {dinero(g.tips)} de propinas</dd></div>
        {rating.total > 0 && <div><dt>Tu calificación</dt><dd>{rating.average.toFixed(1)} de 5</dd><dd className="cifras-pie">{rating.total} {rating.total === 1 ? 'cliente te calificó' : 'clientes te calificaron'}</dd></div>}
      </dl>

      <section className="panel-card">
        <h2>Efectivo por entregar</h2>
        <p className="efectivo"><strong>{dinero(cash.owed)}</strong> <span className={`badge ${Number(cash.owed) > 0 ? 'badge-warning' : 'badge-success'}`}>{Number(cash.owed) > 0 ? 'Pendiente' : 'Al día'}</span></p>
        <p className="form-hint">Es lo que cobraste en efectivo menos tu ganancia de esos pedidos. Se pone en cero cuando el administrador marca que lo recibió.</p>
        {cash.orders.length > 0 && (
          <div className="table-container">
            <table className="data-table apilable">
              <thead><tr><th>Pedido</th><th>Entregado</th><th className="numero">Cobraste</th><th className="numero">Es tuyo</th><th className="numero">Por entregar</th></tr></thead>
              <tbody>
                {cash.orders.map((o) => (
                  <tr key={o.id}><td data-l="Pedido"><strong>{numeroDe(o)}</strong><small>{o.restaurant_name}</small></td><td data-l="Entregado">{fechaYHora(o.delivered_at)}</td><td className="numero" data-l="Cobraste">{dinero(o.collected)}</td><td className="numero" data-l="Es tuyo">{dinero(o.kept)}</td><td className="numero" data-l="Por entregar"><strong>{dinero(o.owed)}</strong></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {receipts.length > 0 && (
          <div className="recibos">
            <h3>Ya entregado</h3>
            <ul>{receipts.map((r) => <li key={r.id}><span>{fechaYHora(r.created_at)}, {r.orders_count} {r.orders_count === 1 ? 'pedido' : 'pedidos'}</span><strong>{dinero(r.amount)}</strong></li>)}</ul>
          </div>
        )}
      </section>

      <section className="panel-card">
        <h2>Por día</h2>
        {days.length === 0 ? <p className="form-hint">Aquí aparecerá lo que ganes en cada entrega.</p> : (
          <div className="table-container">
            <table className="data-table apilable">
              <thead><tr><th>Día</th><th className="numero">Entregas</th><th className="numero">Envíos</th><th className="numero">Propinas</th><th className="numero">Total</th></tr></thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date}><td className="todo"><strong>{deDia(d.date)}</strong></td><td className="numero" data-l="Entregas">{d.deliveries}</td><td className="numero" data-l="Envíos">{dinero(d.fees)}</td><td className="numero" data-l="Propinas">{dinero(d.tips)}</td><td className="numero" data-l="Total"><strong>{dinero(Number(d.fees) + Number(d.tips))}</strong></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default Ganancias;
