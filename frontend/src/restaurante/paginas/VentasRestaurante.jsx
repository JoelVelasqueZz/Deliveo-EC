import { useState, useEffect, useCallback } from 'react';
import { miRestaurante } from '../api/restaurante';
import { CuentaRestaurante, DetalleLiquidacion, semanaDe } from '../../compartido/componentes/DetalleLiquidacion';
import { dinero, diaLargo, diaEnEcuador, mensajeDe } from '../../compartido/utilidades/formato';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';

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
      <header className="panel-cabeza">
        <div>
          <h1>Ventas</h1>
          <p>Lo que vendes, la comisión y lo que recibes cada semana</p>
        </div>
      </header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}

      <section>
        <div className="rango">
          {RANGOS.map(([texto, dias]) => {
            const activo = rango.startDate === diaEnEcuador(dias) && rango.endDate === diaEnEcuador();
            return <button key={texto} className={`ficha ${activo ? 'active' : ''}`} aria-pressed={activo} onClick={() => setRango({ startDate: diaEnEcuador(dias), endDate: diaEnEcuador() })}>{texto}</button>;
          })}
          <input type="date" className="form-input" aria-label="Desde" value={rango.startDate} max={rango.endDate} onChange={(e) => setRango({ ...rango, startDate: e.target.value })} />
          a
          <input type="date" className="form-input" aria-label="Hasta" value={rango.endDate} min={rango.startDate} onChange={(e) => setRango({ ...rango, endDate: e.target.value })} />
        </div>
        {t && (
          <dl className="cifras">
            <div><dt>Te corresponde</dt><dd>{dinero(t.payout)}</dd></div>
            <div><dt>Productos vendidos</dt><dd>{dinero(t.sales)}</dd></div>
            <div><dt>Comisión</dt><dd>{dinero(t.commission)}</dd></div>
            <div><dt>Pedidos entregados</dt><dd>{t.orders}</dd></div>
            <div><dt>Cancelados</dt><dd>{t.cancelled}</dd></div>
          </dl>
        )}
      </section>

      {ventas && (
        <section className="panel-card">
          <h2>Por día</h2>
          {ventas.days.length === 0 ? <p className="form-hint">No hay pedidos entregados en esas fechas.</p> : (
            <div className="table-container">
              <table className="data-table apilable">
                <thead><tr><th>Día</th><th className="numero">Pedidos</th><th className="numero">Productos</th><th className="numero">Cupones</th><th className="numero">IVA</th><th className="numero">Comisión</th><th className="numero">Te corresponde</th></tr></thead>
                <tbody>
                  {ventas.days.map((d) => (
                    <tr key={d.date}>
                      <td className="todo"><strong>{diaLargo(`${d.date}T12:00:00-05:00`)}</strong></td><td className="numero" data-l="Pedidos">{d.orders_count}</td><td className="numero" data-l="Productos">{dinero(d.sales)}</td><td className="numero" data-l="Cupones">{dinero(d.discounts)}</td>
                      <td className="numero" data-l="IVA">{dinero(d.tax)}</td><td className="numero" data-l="Comisión">{dinero(d.commission)}</td><td className="numero" data-l="Te corresponde"><strong>{dinero(d.payout)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <div className="panel-dos">
        {ventas?.products.length > 0 && (
          <section className="panel-card">
            <h2>Lo más vendido</h2>
            <div className="table-container">
              <table className="data-table">
                <thead><tr><th>Producto</th><th className="numero">Unidades</th><th className="numero">Ventas</th></tr></thead>
                <tbody>{ventas.products.map((p) => <tr key={p.name}><td>{p.name}</td><td className="numero">{p.quantity}</td><td className="numero">{dinero(p.sales)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        )}
        {semanas && (
          <section className="panel-card">
            <h2>Esta semana, hasta ahora</h2>
            <p className="form-hint">Del {semanaDe(semanas.current)}. Se cierra sola al terminar el domingo.</p>
            <CuentaRestaurante cuenta={semanas.current} />
          </section>
        )}
      </div>

      {semanas && (
        <section className="panel-card">
          <h2>Liquidaciones</h2>
          {semanas.settlements.length === 0 && <p className="form-hint">Aquí aparecerá cada semana cerrada, con lo que te debe la plataforma y si ya se pagó.</p>}
          <div className="panel-lista">
            {semanas.settlements.map((s) => (
              <div key={s.id}>
                <div className="panel-row">
                  <div><strong>{semanaDe(s)}</strong><small>{s.orders_count} {s.orders_count === 1 ? 'pedido' : 'pedidos'}</small></div>
                  <strong className="panel-monto">{dinero(s.amount)}</strong>
                  <span className={`badge ${s.status === 'paid' ? 'badge-success' : 'badge-warning'}`}>{s.status === 'paid' ? 'Saldada' : 'Pendiente'}</span>
                  <button className="btn btn-outline btn-sm" aria-expanded={abierta === s.id} onClick={() => setAbierta(abierta === s.id ? null : s.id)}>{abierta === s.id ? 'Ocultar' : 'Ver detalle'}</button>
                </div>
                {abierta === s.id && <DetalleLiquidacion id={s.id} cargar={miRestaurante.getSettlement} />}
              </div>
            ))}
          </div>
          {semanas.pages > 1 && (
          <nav className="paginas" aria-label="Páginas">
            <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}><Icono nombre="atras" /> Más recientes</button>
            <span>Página {pagina} de {semanas.pages}</span>
            <button className="btn btn-outline btn-sm" disabled={pagina >= semanas.pages} onClick={() => setPagina(pagina + 1)}>Anteriores <Icono nombre="adelante" /></button>
          </nav>
        )}
        </section>
      )}
    </div>
  );
}

export default VentasRestaurante;
