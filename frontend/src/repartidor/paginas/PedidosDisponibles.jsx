import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import deliveryService from '../api/entregas';
import Ruta from '../componentes/Ruta';
import Comanda, { Nota } from '../../compartido/componentes/Comanda';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { preguntar } from '../../compartido/utilidades/avisos';
import { dinero, mensajeDe } from '../../compartido/utilidades/formato';
import { paymentToCollect } from '../../pedidos/utilidades/pago-pedido';
import { ENTREGA } from '../../pedidos/utilidades/estado-pedido';
import './Reparto.css';

const PedidosDisponibles = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const fetchOrders = useCallback(async () => {
    try {
      const data = await deliveryService.getAvailableOrders();
      setOrders(data.orders || []);
      setError('');
    } catch (error) {
      console.error('Error al cargar pedidos:', error?.message);
      setError('No se pudieron cargar los pedidos');
    } finally {
      setLoading(false);
    }
  }, []);
  useEnVivo(fetchOrders, (evento) => evento.type === 'available');

  const handleAcceptOrder = async (order) => {
    const orderId = order.id;
    if (!await preguntar('¿Llevas este pedido?', { texto: `${order.restaurant_name ? `De ${order.restaurant_name} a` : 'A'} ${order.street}, ${order.city}.`, confirmar: 'Sí, lo llevo' })) return;

    setAccepting(orderId);
    try {
      await deliveryService.acceptOrder(orderId);
      navigate('/delivery/my-deliveries');
    } catch (error) {
      console.error('Error al aceptar pedido:', error?.message);
      await fetchOrders(); // otro repartidor pudo tomarlo antes
      setError(mensajeDe(error, 'No se pudo aceptar el pedido'));
    } finally {
      setAccepting(null);
    }
  };

  if (loading) return <Cargando texto="Buscando pedidos..." />;

  return (
    <div className="panel-page reparto">
      <header className="panel-cabeza">
        <div>
          <h1>Disponibles</h1>
          <p>Aparecen aquí al instante, sin recargar</p>
        </div>
        <button onClick={fetchOrders} className="btn btn-outline"><Icono nombre="refrescar" /> Actualizar</button>
      </header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}

      {orders.length === 0 ? <Vacio icono="moto" titulo="No hay pedidos por ahora" texto="En cuanto un restaurante tenga uno listo, lo verás aquí." /> : (
        <div className="reparto-lista">
          {orders.map((order) => (
            <Comanda key={order.id} order={order} nivel="h2" tono="nueva" avance={false}
              sub={<><strong>{order.restaurant_name}</strong><br />Espera hace {Math.floor(order.minutes_waiting || 0)} min</>}
              lado={order.earnings && <span className="reparto-gana"><strong>+{dinero(order.earnings)}</strong><small>ganas</small></span>}
              pie={<button onClick={() => handleAcceptOrder(order)} className="btn btn-primary btn-lg" disabled={accepting === order.id}>{accepting === order.id ? 'Aceptando...' : 'Aceptar pedido'}</button>}>
              <Ruta order={order} />
              {order.payment_method === 'cash' && <Nota icono="efectivo">{paymentToCollect(order)}</Nota>}
              <div className="reparto-datos">
                {order.payment_method !== 'cash' && <p><Icono nombre="tarjeta" /> {paymentToCollect(order)}</p>}
                {order.delivery_option && <p><Icono nombre={ENTREGA[order.delivery_option].icono} /> {ENTREGA[order.delivery_option].nombre}{order.needs_pin && ', con PIN'}</p>}
                {order.earnings && <p><Icono nombre="moto" /> Envío {dinero(order.courier_fee)}{Number(order.tip_amount) > 0 && ` y propina ${dinero(order.tip_amount)}`}</p>}
              </div>
            </Comanda>
          ))}
        </div>
      )}
    </div>
  );
};

export default PedidosDisponibles;
