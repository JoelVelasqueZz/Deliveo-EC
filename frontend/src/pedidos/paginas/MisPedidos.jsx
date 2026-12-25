import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { orderService } from '../api/pedidos';
import PedirDeNuevo from '../componentes/PedirDeNuevo';
import Comanda, { Nota } from '../../compartido/componentes/Comanda';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import { preguntar } from '../../compartido/utilidades/avisos';
import { paymentMethod, paymentStatusText } from '../utilidades/pago-pedido';
import { ESTADOS, estadoPedido, esRetiro, numeroDe, sePuedeCancelar } from '../utilidades/estado-pedido';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, diaYHora, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import './MisPedidos.css';

function MisPedidos() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const pedido = useRef(null); // ignora la respuesta de un filtro que ya se cambió
  const loadOrders = useCallback(async () => {
    const este = {};
    pedido.current = este;
    try {
      const data = await orderService.getUserOrders(filter === 'all' ? null : filter);
      if (pedido.current !== este) return;
      setOrders(data.orders || []);
      setError('');
    } catch (err) {
      console.error('❌ [MisPedidos.jsx] Error al cargar órdenes:', err?.message);
      if (pedido.current === este) setError('Error al cargar tus pedidos');
    } finally {
      if (pedido.current === este) setLoading(false);
    }
  }, [filter]);
  useEffect(() => { setLoading(true); }, [filter]);
  useEnVivo(loadOrders); // se actualiza sin quitar la lista de la pantalla

  const handleCancelOrder = async (orderId) => {
    if (!await preguntar('¿Cancelar este pedido?', { texto: 'No tiene costo mientras el restaurante no lo haya aceptado.', confirmar: 'Sí, cancelar', cancelar: 'No, seguir con él', peligro: true })) {
      return;
    }

    try {
      await orderService.cancelOrder(orderId);
      await loadOrders();
    } catch (err) {
      console.error('Error al cancelar pedido:', err?.message);
      setError(mensajeDe(err, 'No se pudo cancelar el pedido'));
    }
  };

  if (loading) return <Cargando texto="Cargando tus pedidos..." />;

  const enCurso = orders.filter((o) => !['delivered', 'cancelled'].includes(o.status));
  const terminados = orders.filter((o) => ['delivered', 'cancelled'].includes(o.status));
  const donde = (o) => (esRetiro(o) ? 'Retiro en el local' : o.street && o.city ? [o.street, o.city, o.postal_code, o.reference].filter(Boolean).join(', ') : 'Dirección no especificada');
  const porPagar = (o) => o.status === 'pending' && !o.has_receipt;
  const pago = (o) => [paymentMethod(o).text, paymentStatusText(o)?.toLowerCase()].filter(Boolean).join(', ');

  return (
    <div className="pagina contenedor pedidos">
      <header className="pagina-cabeza"><h1>Mis pedidos</h1></header>

      <div className="fichas pedidos-filtros" role="group" aria-label="Filtrar por estado">
        <button type="button" onClick={() => setFilter('all')} className={`ficha ${filter === 'all' ? 'active' : ''}`} aria-pressed={filter === 'all'}>Todos</button>
        {Object.entries(ESTADOS).filter(([estado]) => estado !== 'confirmed').map(([estado, { texto }]) => (
          <button type="button" key={estado} onClick={() => setFilter(estado)} className={`ficha ${filter === estado ? 'active' : ''}`} aria-pressed={filter === estado}>{texto}</button>
        ))}
      </div>

      {error && <Mensaje tipo="error">{error}</Mensaje>}

      {orders.length === 0 && !error && (
        <Vacio icono="comanda" titulo={filter === 'all' ? 'Todavía no tienes pedidos' : 'No tienes pedidos así'} texto={filter === 'all' ? 'Cuando pidas algo, su comanda aparecerá aquí.' : `Ninguno está en "${estadoPedido(filter).texto}".`}>
          <Link to="/menu" className="btn btn-primary">Ver restaurantes</Link>
        </Vacio>
      )}

      {enCurso.length > 0 && (
        <section className="pedidos-activos">
          <h2>En curso</h2>
          <div>
            {enCurso.map((o) => (
              <Comanda key={o.id} order={o} tono={['placed', 'pending'].includes(o.status) ? 'nueva' : 'activa'}
                sub={<><strong>{o.restaurant_name}</strong><br />{fechaYHora(o.created_at)}</>}
                lado={<strong className="pedidos-total">{dinero(o.total)}</strong>}
                pie={(
                  <>
                    <Link to={`/orders/${o.id}`} className={`btn ${porPagar(o) ? 'btn-primary' : 'btn-outline'}`}>{porPagar(o) ? 'Completar el pago' : 'Ver pedido'}</Link>
                    {sePuedeCancelar(o) && <button type="button" onClick={() => handleCancelOrder(o.id)} className="btn btn-danger-suave">Cancelar</button>}
                  </>
                )}>
                <p className="pedidos-dato"><Icono nombre={esRetiro(o) ? 'tienda' : 'ubicacion'} /> {donde(o)}</p>
                <p className="pedidos-dato"><Icono nombre={paymentMethod(o).icono} /> {pago(o)}</p>
                {o.scheduled_for && <Nota icono="calendario">Programado para {diaYHora(o.scheduled_for)}</Nota>}
                {o.status === 'pending' && <Nota icono="reloj">{o.has_receipt ? 'Recibimos tu comprobante y estamos revisando el pago' : 'Falta completar el pago'}</Nota>}
              </Comanda>
            ))}
          </div>
        </section>
      )}

      {terminados.length > 0 && (
        <section className="pedidos-anteriores">
          <h2>Anteriores</h2>
          <ul>
            {terminados.map((o) => (
              <li key={o.id}>
                <div>
                  <h3><Link to={`/orders/${o.id}`}>{o.restaurant_name || `Pedido ${numeroDe(o)}`}</Link></h3>
                  <p>{o.restaurant_name && `${numeroDe(o)}, `}{fechaYHora(o.created_at)}</p>
                  <p>{donde(o)}</p>
                  <p>{pago(o)}</p>
                  {o.scheduled_for && <p>Programado para {diaYHora(o.scheduled_for)}</p>}
                </div>
                <div className="pedidos-monto">
                  <strong className="pedidos-total">{dinero(o.total)}</strong>
                  <span className={`badge ${estadoPedido(o.status).clase}`}>{estadoPedido(o.status).texto}</span>
                </div>
                <PedirDeNuevo order={o} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default MisPedidos;
