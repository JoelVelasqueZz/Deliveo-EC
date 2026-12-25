import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { orderService } from '../api/pedidos';
import PedirDeNuevo from '../componentes/PedirDeNuevo';
import { paymentMethod, paymentStatusText } from '../utilidades/pago-pedido';
import { ESTADOS, estadoPedido, esRetiro, numeroDe, sePuedeCancelar } from '../utilidades/estado-pedido';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { diaYHora, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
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
    if (!window.confirm('¿Cancelar este pedido? No tiene costo mientras el restaurante no lo haya aceptado.')) {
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

  if (loading) {
    return (
      <div className="orders-loading">
        <div className="loading-spinner loading-spinner-primary loading-spinner-xl"></div>
        <p className="text-lg text-muted mt-4">Cargando tus pedidos...</p>
      </div>
    );
  }

  return (
    <div className="orders-page">
      <div className="container container-6xl">
        {/* Header */}
        <div className="orders-header animate-fade-in-up">
          <h1 className="heading-1">📦 Mis Pedidos</h1>
          <p className="text-lg text-muted">Historial completo de tus órdenes</p>
        </div>

        {/* Filters */}
        <div className="orders-filters animate-fade-in-up animate-delay-1">
          <button
            onClick={() => setFilter('all')}
            className={`filter-chip ${filter === 'all' ? 'active' : ''} hover-grow`}
          >
            📋 Todos
          </button>
          {Object.entries(ESTADOS).filter(([estado]) => estado !== 'confirmed').map(([estado, { texto, emoji }]) => (
            <button key={estado} onClick={() => setFilter(estado)} className={`filter-chip ${filter === estado ? 'active' : ''} hover-grow`}>
              {emoji} {texto}
            </button>
          ))}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="alert alert-error animate-shake">
            <span>⚠️</span>
            <p>{error}</p>
          </div>
        )}

        {/* Orders List */}
        {orders.length === 0 ? (
          <div className="orders-empty">
            <div className="empty-state animate-scale-in">
              <div className="empty-icon">📦</div>
              <h2 className="heading-2">No tienes pedidos</h2>
              <p className="text-lg text-muted mb-6">
                {filter !== 'all'
                  ? `No hay pedidos con estado "${estadoPedido(filter).texto}"`
                  : 'Haz tu primer pedido ahora'}
              </p>
              <Link to="/menu">
                <button className="btn btn-primary btn-lg hover-lift">
                  🍽️ Ver restaurantes
                </button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="orders-grid">
            {orders.map((order, index) => {
              const estado = estadoPedido(order.status);
              return (
                <div
                  key={order.id}
                  className="order-card card card-elevated animate-fade-in-up"
                  style={{ animationDelay: `${index * 0.1}s` }}
                >
                  {/* Card Header */}
                  <div className="order-header">
                    <div className="order-info">
                      <h3 className="order-number">{order.restaurant_name || `Pedido ${numeroDe(order)}`}</h3>
                      <p className="order-date text-muted">
                        {order.restaurant_name && `${numeroDe(order)} · `}{fechaYHora(order.created_at)}
                      </p>
                    </div>
                    <span className={`badge ${estado.clase} badge-dot animate-status-update`}>
                      {estado.emoji} {estado.texto}
                    </span>
                  </div>

                  {/* Card Body */}
                  <div className="order-body">
                    {order.scheduled_for && (
                      <div className="order-detail-row">
                        <span className="detail-icon">🗓️</span>
                        <div className="detail-content">
                          <span className="detail-label">Programado para:</span>
                          <span className="detail-value">{diaYHora(order.scheduled_for)}</span>
                        </div>
                      </div>
                    )}
                    <div className="order-detail-row">
                      <span className="detail-icon">{esRetiro(order) ? '🏪' : '📍'}</span>
                      <div className="detail-content">
                        <span className="detail-label">{esRetiro(order) ? 'Entrega:' : 'Dirección:'}</span>
                        <span className="detail-value">
                          {esRetiro(order) ? 'Retiro en el local' : order.street && order.city
                            ? `${order.street}, ${order.city}${order.postal_code ? ` (${order.postal_code})` : ''}${order.reference ? ` - ${order.reference}` : ''}`
                            : 'No especificada'}
                        </span>
                      </div>
                    </div>
                    <div className="order-detail-row">
                      <span className="detail-icon">
                        {paymentMethod(order).icon}
                      </span>
                      <div className="detail-content">
                        <span className="detail-label">Método de pago:</span>
                        <span className="detail-value">
                          {[paymentMethod(order).text, paymentStatusText(order)].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="order-footer">
                    <div className="order-total">
                      <span className="total-label">Total:</span>
                      <span className="total-value text-gradient">
                        ${parseFloat(order.total).toFixed(2)}
                      </span>
                    </div>
                    <div className="order-actions">
                      <Link to={`/orders/${order.id}`}>
                        <button className="btn btn-primary btn-sm hover-lift">
                          Ver Detalle
                        </button>
                      </Link>
                      <PedirDeNuevo order={order} />
                      {sePuedeCancelar(order) && (
                        <button
                          onClick={() => handleCancelOrder(order.id)}
                          className="btn btn-danger btn-sm hover-shrink"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default MisPedidos;