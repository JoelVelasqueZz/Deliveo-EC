import { useState, useEffect, useCallback } from 'react';
import { miRestaurante } from '../api/restaurante';
import { CuentaRestaurante, DetalleLiquidacion, semanaDe } from '../../compartido/componentes/DetalleLiquidacion';
import { dinero, diaLargo, diaEnEcuador, mensajeDe } from '../../compartido/utilidades/formato';
import '../../compartido/estilos/paneles.css';

const RANGOS = [['Hoy', 0], ['7 días', 6], ['30 días', 29]];

function VentasRestaurante() {
  const [rango, setRango] = useState({ startDate: diaEnEcuador(6), endDate: diaEnEcuador() });
  const [ventas, setVentas] = useState(null);
  const [semanas, setSemanas] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [abierta, setAbierta] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!rango.startDate || !rango.endDate) return undefined;
    let vigente = true;
    miRestaurante.getSales(rango)
      .then((datos) => { if (vigente) { setVentas(datos); setError(''); } })
      .catch((err) => { if (vigente) setError(mensajeDe(err, 'No se pudieron cargar las ventas')); });
    return () => { vigente = false; };
  }, [rango]);
  const cargarSemanas = useCallback(() => miRestaurante.getSettlements(pagina).then(setSemanas).catch((err) => setError(mensajeDe(err, 'No se pudieron cargar las liquidaciones'))), [pagina]);
  useEffect(() => { cargarSemanas(); }, [cargarSemanas]);

  const t = ventas?.totals;
  return (
    <div className="panel-page">
      <div className="container container-6xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">💵 Ventas</h1>
            <p className="text-lg text-muted">Lo que vendes, la comisión y lo que recibes cada semana</p>
          </div>
        </div>
        {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}

        <section className="panel-card">
          <h2>📊 Pedidos entregados</h2>
          <div className="panel-dates">
            {RANGOS.map(([texto, dias]) => <button key={texto} className="btn btn-outline btn-sm" onClick={() => setRango({ startDate: diaEnEcuador(dias), endDate: diaEnEcuador() })}>{texto}</button>)}
            <input type="date" className="form-input" aria-label="Desde" value={rango.startDate} max={rango.endDate} onChange={(e) => setRango({ ...rango, startDate: e.target.value })} />
            a
            <input type="date" className="form-input" aria-label="Hasta" value={rango.endDate} min={rango.startDate} onChange={(e) => setRango({ ...rango, endDate: e.target.value })} />
          </div>
          {t && (
            <>
              <div className="panel-figures">
                <div className="main"><span>Te corresponde</span><strong>{dinero(t.payout)}</strong></div>
                <div><span>Productos vendidos</span><strong>{dinero(t.sales)}</strong></div>
                <div><span>Comisión</span><strong>{dinero(t.commission)}</strong></div>
                <div><span>Entregados</span><strong>{t.orders}</strong></div>
                <div><span>Cancelados</span><strong>{t.cancelled}</strong></div>
              </div>
              {ventas.days.length > 0 && (
                <div className="panel-table">
                  <table>
                    <thead><tr><th>Día</th><th>Pedidos</th><th>Productos</th><th>Cupones</th><th>IVA</th><th>Comisión</th><th>Te corresponde</th></tr></thead>
                    <tbody>
                      {ventas.days.map((d) => (
                        <tr key={d.date}><td>{diaLargo(`${d.date}T12:00:00-05:00`)}</td><td>{d.orders_count}</td><td>{dinero(d.sales)}</td><td>{dinero(d.discounts)}</td><td>{dinero(d.tax)}</td><td>{dinero(d.commission)}</td><td><strong>{dinero(d.payout)}</strong></td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {ventas.days.length === 0 && <p className="form-hint">No hay pedidos entregados en esas fechas.</p>}
            </>
          )}
        </section>

        {ventas?.products.length > 0 && (
          <section className="panel-card">
            <h2>🏆 Lo más vendido</h2>
            <div className="panel-table">
              <table>
                <thead><tr><th>Producto</th><th>Unidades</th><th>Ventas</th></tr></thead>
                <tbody>{ventas.products.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.quantity}</td><td>{dinero(p.sales)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        {semanas && (
          <section className="panel-card">
            <h2>📅 Esta semana, hasta ahora</h2>
            <p className="form-hint">Del {semanaDe(semanas.current)}. Se cierra sola al terminar el domingo.</p>
            <CuentaRestaurante cuenta={semanas.current} />
          </section>
        )}
        {semanas && (
          <section className="panel-card">
            <h2>🧾 Liquidaciones</h2>
            {semanas.settlements.length === 0 && <p className="form-hint">Aquí aparecerá cada semana cerrada, con lo que te debe la plataforma y si ya se pagó.</p>}
            {semanas.settlements.map((s) => (
              <div key={s.id} className="settlement">
                <div className="panel-row">
                  <div><strong>{semanaDe(s)}</strong><p className="form-hint">{s.orders_count} {s.orders_count === 1 ? 'pedido' : 'pedidos'}</p></div>
                  <strong>{dinero(s.amount)}</strong>
                  <span className={`badge ${s.status === 'paid' ? 'badge-success' : 'badge-warning'}`}>{s.status === 'paid' ? 'Saldada' : 'Pendiente'}</span>
                  <button className="btn btn-outline btn-sm" aria-expanded={abierta === s.id} onClick={() => setAbierta(abierta === s.id ? null : s.id)}>{abierta === s.id ? 'Ocultar' : 'Ver detalle'}</button>
                </div>
                {abierta === s.id && <DetalleLiquidacion id={s.id} cargar={miRestaurante.getSettlement} />}
              </div>
            ))}
            {semanas.pages > 1 && (
              <div className="panel-pages">
                <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>← Más recientes</button>
                <button className="btn btn-outline btn-sm" disabled={pagina >= semanas.pages} onClick={() => setPagina(pagina + 1)}>Anteriores →</button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default VentasRestaurante;
