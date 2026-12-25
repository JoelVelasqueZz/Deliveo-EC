import { useState, useCallback } from 'react';
import deliveryService from '../api/entregas';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, diaLargo, fechaYHora } from '../../compartido/utilidades/formato';
import { numeroDe } from '../../pedidos/utilidades/estado-pedido';
import './Ganancias.css';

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

  if (!datos) {
    return <div className="earnings-page">{error ? <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div> : <p>Cargando tus ganancias...</p>}</div>;
  }
  const { earnings: g, days, cash, receipts, rating } = datos;
  const debe = Number(cash.owed);

  return (
    <div className="earnings-page">
      <h1>💰 Mis Ganancias</h1>
      {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}

      <div className="earnings-cards">
        <div className="earnings-card"><span>Hoy</span><strong>{dinero(g.today)}</strong></div>
        <div className="earnings-card"><span>Esta semana</span><strong>{dinero(g.week)}</strong></div>
        <div className="earnings-card"><span>Desde el inicio</span><strong>{dinero(g.total)}</strong><small>{g.deliveries} {g.deliveries === 1 ? 'entrega' : 'entregas'}: {dinero(g.fees)} de envíos y {dinero(g.tips)} de propinas</small></div>
        {rating.total > 0 && <div className="earnings-card"><span>Tu calificación</span><strong>⭐ {rating.average.toFixed(1)}</strong><small>{rating.total} {rating.total === 1 ? 'cliente te calificó' : 'clientes te calificaron'}</small></div>}
      </div>

      <section className="earnings-section">
        <h2>💵 Efectivo por entregar</h2>
        <p className={`cash-owed ${debe > 0 ? 'pending' : ''}`}>{dinero(cash.owed)}</p>
        <p className="form-hint">Es lo que cobraste en efectivo menos tu ganancia de esos pedidos. Se pone en cero cuando el administrador marca que lo recibió.</p>
        {cash.orders.length > 0 && (
          <div className="table-scroll">
            <table className="earnings-table">
              <thead><tr><th>Pedido</th><th>Entregado</th><th>Cobraste</th><th>Es tuyo</th><th>Por entregar</th></tr></thead>
              <tbody>
                {cash.orders.map((o) => (
                  <tr key={o.id}><td>{numeroDe(o)}<small>{o.restaurant_name}</small></td><td>{fechaYHora(o.delivered_at)}</td><td>{dinero(o.collected)}</td><td>{dinero(o.kept)}</td><td><strong>{dinero(o.owed)}</strong></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {receipts.length > 0 && (
          <>
            <h3>Ya entregado</h3>
            <ul className="receipts-list">{receipts.map((r) => <li key={r.id}><span>{fechaYHora(r.created_at)} · {r.orders_count} {r.orders_count === 1 ? 'pedido' : 'pedidos'}</span><strong>{dinero(r.amount)}</strong></li>)}</ul>
          </>
        )}
      </section>

      <section className="earnings-section">
        <h2>📅 Por día</h2>
        {days.length === 0 ? <p className="form-hint">Aquí aparecerá lo que ganes en cada entrega.</p> : (
          <div className="table-scroll">
            <table className="earnings-table">
              <thead><tr><th>Día</th><th>Entregas</th><th>Envíos</th><th>Propinas</th><th>Total</th></tr></thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date}><td>{deDia(d.date)}</td><td>{d.deliveries}</td><td>{dinero(d.fees)}</td><td>{dinero(d.tips)}</td><td><strong>{dinero(Number(d.fees) + Number(d.tips))}</strong></td></tr>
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
