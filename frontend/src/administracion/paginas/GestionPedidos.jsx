import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminService } from '../api/administracion';
import { restaurantService } from '../api/restaurantes';
import { paymentMethod, paymentStatusText } from '../../pedidos/utilidades/pago-pedido';
import { ESTADOS, estadoPedido, esAnterior, esRetiro } from '../../pedidos/utilidades/estado-pedido';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { diaYHora, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import './GestionPedidos.css';

// A dónde puede hacer avanzar un administrador cada pedido, como lo haría el restaurante. El servidor lo comprueba.
const SIGUIENTE = { placed: ['preparing'], preparing: ['ready'] };
const cambiosDe = (order) => {
  if (['delivered', 'cancelled'].includes(order.status)) return [];
  const avances = esAnterior(order) ? { confirmed: ['preparing', 'ready'], preparing: ['ready'] } : SIGUIENTE;
  return [...(avances[order.status] ?? []), 'cancelled'];
};
const COLOR = { pending: 'warning', scheduled: 'info', placed: 'warning', preparing: 'primary', delivered: 'success', cancelled: 'error' };

const SIN_FILTROS = { status: '', searchTerm: '', dateFrom: '', dateTo: '', restaurant: '', refunds: '' };

function GestionPedidos() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [parametros] = useSearchParams();
  const [filters, setFilters] = useState({ ...SIN_FILTROS, refunds: parametros.get('refunds') ? 'true' : '' });
  const [restaurants, setRestaurants] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [prepMinutes, setPrepMinutes] = useState('30');
  const [updating, setUpdating] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    restaurantService.getAll().then((data) => setRestaurants(data.restaurants)).catch((err) => console.error('Error al cargar restaurantes:', err?.message));
  }, []);

  const pedido = useRef(null); // ignora la respuesta de un filtro que ya se cambió
  const loadOrders = useCallback(async () => {
    const este = {};
    pedido.current = este;
    try {
      const data = await adminService.getAllOrders({
        ...(filters.status && { status: filters.status }),
        ...(filters.searchTerm && { search: filters.searchTerm }),
        ...(filters.dateFrom && { dateFrom: filters.dateFrom }),
        ...(filters.dateTo && { dateTo: filters.dateTo }),
        ...(filters.restaurant && { restaurant_id: filters.restaurant }),
        ...(filters.refunds && { refunds: 'true' })
      });
      if (pedido.current !== este) return;
      setOrders(data.orders || []);
      setError('');
    } catch (err) {
      console.error('❌ Error al cargar pedidos:', err?.message);
      if (pedido.current === este) setError('Error al cargar los pedidos');
    } finally {
      if (pedido.current === este) setLoading(false);
    }
  }, [filters]);
  useEnVivo(loadOrders); // se actualiza sin quitar la lista de la pantalla

  const handleStatusChange = (order) => {
    setSelectedOrder(order);
    setNewStatus('');
    setStatusNotes('');
    setPrepMinutes('30');
    setModalError('');
    setShowStatusModal(true);
  };

  const handleUpdateStatus = async () => {
    if (!selectedOrder || !newStatus) return;

    try {
      setUpdating(true);
      setModalError('');

      await adminService.updateOrderStatus(selectedOrder.id, {
        status: newStatus, notes: statusNotes, ...(newStatus === 'preparing' && { prep_minutes: Number(prepMinutes) })
      });
      await loadOrders();

      setShowStatusModal(false);
      setSelectedOrder(null);
      setStatusNotes('');
    } catch (err) {
      console.error('Error al actualizar estado:', err?.message);
      setModalError(mensajeDe(err, 'Error al actualizar el estado del pedido'));
    } finally {
      setUpdating(false);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const clearFilters = () => {
    setFilters(SIN_FILTROS);
  };

  if (loading && orders.length === 0) {
    return (
      <div className="admin-orders-loading">
        <div className="loading-spinner loading-spinner-primary loading-spinner-xl"></div>
        <p className="text-lg text-muted mt-4">Cargando pedidos...</p>
      </div>
    );
  }

  return (
    <div className="admin-orders">
      <div className="container container-7xl">
        {/* Header */}
        <div className="admin-header animate-fade-in-up">
          <div>
            <h1 className="heading-1">📦 Gestión de Pedidos</h1>
            <p className="text-lg text-muted">
              Administra todos los pedidos del sistema
            </p>
          </div>
          <Link to="/admin/dashboard" className="btn btn-secondary">
            ← Volver al Dashboard
          </Link>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="alert alert-error animate-shake" style={{ marginBottom: '2rem' }}>
            <span>⚠️</span>
            <p>{error}</p>
          </div>
        )}

        {/* Filters */}
        <div className="filters-card card card-elevated animate-fade-in-up animate-delay-1">
          <div className="filters-grid">
            <div className="filter-group">
              <label className="filter-label">Estado</label>
              <select
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className="filter-select"
              >
                <option value="">Todos los estados</option>
                {Object.entries(ESTADOS).map(([estado, { texto, emoji }]) => (
                  <option key={estado} value={estado}>{emoji} {texto}</option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label className="filter-label" htmlFor="f-restaurant">Restaurante</label>
              <select id="f-restaurant" value={filters.restaurant} onChange={(e) => handleFilterChange('restaurant', e.target.value)} className="filter-select">
                <option value="">Todos</option>
                {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>

            <div className="filter-group">
              <label className="filter-label">Buscar</label>
              <input
                type="text"
                value={filters.searchTerm}
                onChange={(e) => handleFilterChange('searchTerm', e.target.value)}
                placeholder="ID, nombre o correo..."
                className="filter-input"
              />
            </div>

            <div className="filter-group">
              <label className="filter-label">Desde</label>
              <input
                type="date"
                value={filters.dateFrom}
                onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
                className="filter-input"
              />
            </div>

            <div className="filter-group">
              <label className="filter-label">Hasta</label>
              <input
                type="date"
                value={filters.dateTo}
                onChange={(e) => handleFilterChange('dateTo', e.target.value)}
                className="filter-input"
              />
            </div>
          </div>

          <label className="refunds-filter">
            <input type="checkbox" checked={Boolean(filters.refunds)} onChange={(e) => handleFilterChange('refunds', e.target.checked ? 'true' : '')} /> Solo transferencias por devolver
          </label>

          {Object.values(filters).some(Boolean) && (
            <button onClick={clearFilters} className="btn btn-ghost btn-sm">
              🗑️ Limpiar filtros
            </button>
          )}
        </div>

        {/* Orders Table */}
        <div className="orders-table-container card card-elevated animate-fade-in-up animate-delay-2">
          {orders.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📦</div>
              <h3 className="empty-title">No hay pedidos</h3>
              <p className="empty-description">
                No se encontraron pedidos con los filtros aplicados
              </p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Restaurante</th>
                    <th>Cliente</th>
                    <th>Fecha</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Dirección</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map(order => {
                    try {
                      // Validaciones defensivas
                      if (!order || !order.id) {
                        console.warn('Orden inválida encontrada:', order);
                        return null;
                      }

                      const estado = estadoPedido(order.status);
                      const cambios = cambiosDe(order);
                      const orderId = String(order.id).substring(0, 8).toUpperCase();
                      const orderTotal = parseFloat(order.total || 0).toFixed(2);

                      return (
                        <tr key={order.id} className="order-row">
                          <td className="order-id">#{orderId}</td>
                          <td>{order.restaurant_name || restaurants.find((r) => r.id === order.restaurant_id)?.name || '—'}</td>
                          <td>
                            <div className="customer-info">
                              <div className="customer-name">{order.user_name || 'Desconocido'}</div>
                              <div className="customer-email">{order.user_email || 'N/A'}</div>
                            </div>
                          </td>
                          <td className="order-date">{fechaYHora(order.created_at)}{order.scheduled_for && <div className="order-scheduled">🗓️ Para {diaYHora(order.scheduled_for)}</div>}</td>
                          <td className="order-items">{order.item_count || 0} item(s)</td>
                          <td className="order-total">
                            ${orderTotal}
                            <div className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 400 }}>
                              {paymentMethod(order).icon} {paymentStatusText(order) || paymentMethod(order).text}
                            </div>
                          </td>
                        <td className="order-address">
                          {esRetiro(order) ? '🏪 Retiro en el local' : order.street && order.city ? (
                            <div className="address-info">
                              <div>{order.street}</div>
                              <div className="text-muted">{order.city}</div>
                            </div>
                          ) : (
                            <span className="text-muted">No especificada</span>
                          )}
                        </td>
                        <td>
                          <span className={`status-badge status-${COLOR[order.status] ?? 'info'}`}>
                            {estado.emoji} {estado.texto}
                          </span>
                        </td>
                        <td>
                          <div className="action-buttons">
                            <Link
                              to={`/orders/${order.id}`}
                              className="btn-icon btn-icon-sm"
                              title="Ver detalle"
                            >
                              👁️
                            </Link>
                            <button
                              onClick={() => handleStatusChange(order)}
                              className="btn-icon btn-icon-sm"
                              title={cambios.length ? 'Cambiar estado' : 'Este pedido ya terminó'}
                              disabled={cambios.length === 0}
                              style={cambios.length ? undefined : { opacity: 0.4, cursor: 'not-allowed' }}
                            >
                              🔄
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    } catch (renderError) {
                      console.error('❌ Error renderizando orden:', order, renderError);
                      return null;
                    }
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Status Update Modal */}
        {showStatusModal && selectedOrder && (
          <div className="modal-overlay" onClick={() => !updating && setShowStatusModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2 className="modal-title">Actualizar Estado del Pedido</h2>
                <button
                  className="modal-close"
                  onClick={() => setShowStatusModal(false)}
                  disabled={updating}
                >
                  ✕
                </button>
              </div>

              <div className="modal-body">
                <div className="order-info-summary">
                  <p><strong>Pedido:</strong> #{selectedOrder.id}</p>
                  <p><strong>Cliente:</strong> {selectedOrder.user_name}</p>
                  <p><strong>Total:</strong> ${parseFloat(selectedOrder.total || 0).toFixed(2)}</p>
                </div>

                <div className="form-group">
                  <label className="form-label">Nuevo Estado</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="form-select"
                    disabled={updating}
                  >
                    <option value="" disabled>Selecciona un estado</option>
                    {cambiosDe(selectedOrder).map((estado) => (
                      <option key={estado} value={estado}>{ESTADOS[estado].emoji} {ESTADOS[estado].texto}</option>
                    ))}
                  </select>
                </div>

                {newStatus === 'preparing' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="prep">Minutos de preparación</label>
                    <input id="prep" type="number" min="1" max="180" className="form-input" value={prepMinutes} onChange={(e) => setPrepMinutes(e.target.value)} disabled={updating} />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">{newStatus === 'cancelled' ? 'Motivo (lo verá el cliente)' : 'Notas (opcional)'}</label>
                  <textarea
                    value={statusNotes}
                    onChange={(e) => setStatusNotes(e.target.value)}
                    placeholder={newStatus === 'cancelled' ? 'Por qué se cancela. Si ya pagó, se le devuelve todo' : 'Agregar notas sobre el cambio de estado...'}
                    maxLength={300}
                    className="form-textarea"
                    rows="3"
                    disabled={updating}
                  />
                </div>
              </div>

              {modalError && <div className="alert alert-error" role="alert">⚠️ {modalError}</div>}

              <div className="modal-footer">
                <button
                  onClick={() => setShowStatusModal(false)}
                  className="btn btn-secondary"
                  disabled={updating}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleUpdateStatus}
                  className="btn btn-primary"
                  disabled={updating || !newStatus || (newStatus === 'cancelled' && !statusNotes.trim())}
                >
                  {updating ? (
                    <>
                      <span className="loading-spinner loading-spinner-sm"></span>
                      Actualizando...
                    </>
                  ) : (
                    'Actualizar Estado'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default GestionPedidos;
