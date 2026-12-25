import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import deliveryService from '../api/entregas';
import Dato from '../componentes/Dato';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, mensajeDe } from '../../compartido/utilidades/formato';
import { paymentToCollect } from '../../pedidos/utilidades/pago-pedido';
import { numeroDe, ENTREGA } from '../../pedidos/utilidades/estado-pedido';
import './PedidosDisponibles.css';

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
      setError('Error al cargar pedidos disponibles');
    } finally {
      setLoading(false);
    }
  }, []);
  useEnVivo(fetchOrders, (evento) => evento.type === 'available');

  const handleAcceptOrder = async (orderId) => {
    if (!window.confirm('¿Deseas aceptar este pedido?')) return;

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

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Cargando pedidos disponibles...</p>
      </div>
    );
  }

  return (
    <div className="available-orders-page">
      <header className="page-header">
        <h1>📦 Pedidos Disponibles</h1>
        <button onClick={fetchOrders} className="refresh-btn" disabled={loading}>
          🔄 Actualizar
        </button>
      </header>

      {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}

      {orders.length === 0 ? (
        <div className="no-orders">
          <div className="no-orders-icon">📭</div>
          <h2>No hay pedidos disponibles</h2>
          <p>Los pedidos listos para recoger aparecen aquí al instante, sin recargar</p>
        </div>
      ) : (
        <div className="orders-grid">
          {orders.map(order => (
            <div key={order.id} className="order-card">
              <div className="order-header">
                <h3>{order.restaurant_name || `Pedido ${numeroDe(order)}`}</h3>
                {order.earnings && <span className="order-amount" title="Tu ganancia estimada">+{dinero(order.earnings)}</span>}
              </div>

              <div className="order-info">
                {order.earnings && (
                  <Dato icono="💰" nombre="Tu ganancia estimada">
                    Envío {dinero(order.courier_fee)}{Number(order.tip_amount) > 0 && ` + propina ${dinero(order.tip_amount)}`}
                  </Dato>
                )}
                <Dato icono="🏪" nombre="Recoger en">{order.restaurant_address || order.restaurant_name || 'El local'}</Dato>
                <Dato icono="📍" nombre="Llevar a">{order.street}, {order.city}</Dato>
                {order.reference && <Dato icono="📝" nombre="Referencia" clase="reference">{order.reference}</Dato>}
                {order.delivery_option && <Dato icono={ENTREGA[order.delivery_option].emoji} nombre="Entrega">{ENTREGA[order.delivery_option].nombre}{order.needs_pin && ', con PIN'}</Dato>}
                <Dato icono="💵" nombre="Cobro">{paymentToCollect(order)}</Dato>
                <Dato icono="⏱️" nombre="Esperando" clase="waiting-time">{Math.floor(order.minutes_waiting || 0)} minutos</Dato>
              </div>

              <button
                onClick={() => handleAcceptOrder(order.id)}
                className="accept-btn"
                disabled={accepting === order.id}
              >
                {accepting === order.id ? '⏳ Aceptando...' : '✅ Aceptar Pedido'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PedidosDisponibles;
