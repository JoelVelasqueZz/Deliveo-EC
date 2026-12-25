import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import deliveryService from '../api/entregas';
import Dato from '../componentes/Dato';
import EntradaPin from '../../pedidos/componentes/EntradaPin';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, diaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import { paymentToCollect } from '../../pedidos/utilidades/pago-pedido';
import { numeroDe, ENTREGA } from '../../pedidos/utilidades/estado-pedido';
import './MisEntregas.css';

const mapa = (order) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.street}, ${order.city}`)}`;

const MisEntregas = () => {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const fetchDeliveries = useCallback(async () => {
    try {
      const data = await deliveryService.getMyDeliveries();
      setDeliveries(data.deliveries || []);
    } catch (error) {
      console.error('Error al cargar entregas:', error?.message);
      setError('No se pudieron actualizar tus entregas');
    } finally {
      setLoading(false);
    }
  }, []);
  useEnVivo(fetchDeliveries);

  /** Hace un cambio en un pedido y vuelve a cargar la lista. Devuelve si funcionó. */
  const hacer = async (orderId, accion, mensaje) => {
    setProcessing(orderId);
    setError('');
    setAviso('');
    try {
      await accion();
      setAviso(mensaje);
      return true;
    } catch (error) {
      console.error('Error al actualizar la entrega:', error?.message);
      setError(mensajeDe(error, 'No se pudo actualizar la entrega'));
      return false;
    } finally {
      await fetchDeliveries();
      setProcessing(null);
    }
  };
  const recoger = (order) => window.confirm('¿Confirmar que recogiste el pedido?')
    && hacer(order.id, () => deliveryService.markAsDelivering(order.id), '🚚 Pedido en camino');
  const entregar = (order, pin) => hacer(order.id, () => deliveryService.confirmDelivery(order.id, pin),
    `🎉 Entregado.${order.earnings ? ` Ganaste ${dinero(order.earnings)}.` : ''}${order.collect_amount ? ` Cobraste ${dinero(order.collect_amount)} en efectivo.` : ''}`);

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Cargando entregas...</p>
      </div>
    );
  }

  const activeDeliveries = deliveries.filter(d => d.status === 'delivering');
  const acceptedOrders = deliveries.filter(d => d.status === 'ready');

  const tarjeta = (order, enCamino) => (
    <div key={order.id} className={`delivery-card ${enCamino ? 'active' : ''}`}>
      <div className="card-header">
        <div>
          <h3>{order.restaurant_name ? `${order.restaurant_name} · ` : 'Pedido '}{numeroDe(order)}</h3>
          <span className={`status-badge ${enCamino ? 'delivering' : 'ready'}`}>{enCamino ? '🚚 En Camino' : '📦 Listo para recoger'}</span>
        </div>
        {order.earnings && <span className="amount" title="Tu ganancia">+{dinero(order.earnings)}</span>}
      </div>

      <div className="delivery-info">
        {!enCamino && <Dato icono="🏪" nombre="Recoger en">{order.restaurant_address || order.restaurant_name || 'El local'}</Dato>}
        <Dato icono="👤" nombre="Cliente">{order.customer_name}</Dato>
        <Dato icono="📞" nombre="Teléfono" accion={order.customer_phone && <a href={`tel:${order.customer_phone}`} className="call-btn">📞 Llamar</a>}>{order.customer_phone || 'No registrado'}</Dato>
        <Dato icono="📍" nombre="Dirección">{order.street}, {order.city}</Dato>
        {order.reference && <Dato icono="📝" nombre="Referencia" clase="reference">{order.reference}</Dato>}
        {order.delivery_option && <Dato icono={ENTREGA[order.delivery_option].emoji} nombre="Entrega">{ENTREGA[order.delivery_option].nombre}</Dato>}
        {order.delivery_instructions && <Dato icono="💬" nombre="Instrucciones" clase="reference">{order.delivery_instructions}</Dato>}
        {order.scheduled_for && <Dato icono="🗓️" nombre="Programado para">{diaYHora(order.scheduled_for)}</Dato>}
        <Dato icono="💵" nombre="Cobro">{paymentToCollect(order)}</Dato>
      </div>

      {enCamino ? (
        <div className="delivery-actions">
          <a href={mapa(order)} target="_blank" rel="noreferrer" className="map-btn">🗺️ Ver en Mapa</a>
          {order.needs_pin
            ? <EntradaPin bloqueado={order.pin_blocked} ocupado={processing === order.id} onConfirmar={(pin) => entregar(order, pin)} />
            : (
              <button onClick={() => window.confirm('¿Confirmar que dejaste el pedido?') && entregar(order)} className="confirm-btn" disabled={processing === order.id}>
                {processing === order.id ? '⏳ Confirmando...' : '✅ Confirmar Entrega'}
              </button>
            )}
        </div>
      ) : (
        <button onClick={() => recoger(order)} className="pickup-btn" disabled={processing === order.id}>
          {processing === order.id ? '⏳ Procesando...' : '🚚 Marcar como Recogido'}
        </button>
      )}
    </div>
  );

  return (
    <div className="my-deliveries-page">
      <h1>🚚 Mis Entregas</h1>

      {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}
      {aviso && <div className="alert alert-success" role="status"><p>{aviso}</p></div>}

      {activeDeliveries.length > 0 && (
        <div className="active-delivery-section">
          <h2>⭐ {activeDeliveries.length === 1 ? 'Entrega Activa' : `Entregas Activas (${activeDeliveries.length})`}</h2>
          {activeDeliveries.map((order) => tarjeta(order, true))}
        </div>
      )}

      {acceptedOrders.length > 0 && (
        <div className="accepted-orders-section">
          <h2>📦 Pedidos Aceptados (Para Recoger)</h2>
          {acceptedOrders.map((order) => tarjeta(order, false))}
        </div>
      )}

      {deliveries.length === 0 && (
        <div className="no-deliveries">
          <div className="no-deliveries-icon">📭</div>
          <h2>No tienes entregas activas</h2>
          <p>Acepta pedidos desde la página de disponibles</p>
          <Link to="/delivery/available-orders" className="link-btn">
            Ver Pedidos Disponibles →
          </Link>
        </div>
      )}
    </div>
  );
};

export default MisEntregas;
