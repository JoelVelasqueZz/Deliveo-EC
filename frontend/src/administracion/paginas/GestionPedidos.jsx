import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { adminService } from '../api/administracion';
import { paymentMethod, paymentStatusText } from '../../pedidos/utilidades/pago-pedido';
import './GestionPedidos.css';

function GestionPedidos() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    status: '',
    searchTerm: '',
    dateFrom: '',
    dateTo: ''
  });
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [updating, setUpdating] = useState(false);
  const [modalError, setModalError] = useState('');

  // Estados completos para visualización (incluyendo los que solo repartidores pueden establecer)
  const allStatusOptions = [
    { value: 'pending', label: 'Pendiente', icon: '⏳', color: 'warning' },
    { value: 'confirmed', label: 'Confirmado', icon: '✅', color: 'info' },
    { value: 'preparing', label: 'Preparando', icon: '👨‍🍳', color: 'primary' },
    { value: 'ready', label: 'Listo para Recoger', icon: '📦', color: 'info' },
    { value: 'delivering', label: 'En Camino', icon: '🚚', color: 'info' },
    { value: 'delivered', label: 'Entregado', icon: '🎉', color: 'success' },
    { value: 'cancelled', label: 'Cancelado', icon: '❌', color: 'error' }
  ];

  // "En camino" y "Entregado" los marca el repartidor; "Pendiente" es solo el estado inicial
  const statusOptions = allStatusOptions.filter(s => ['confirmed', 'preparing', 'ready', 'cancelled'].includes(s.value));
  const canChangeStatus = (order) => !['delivering', 'delivered', 'cancelled'].includes(order.status);

  useEffect(() => {
    let vigente = true; // ignora la respuesta de un filtro que ya se cambió

    const loadOrders = async () => {
      try {
        const data = await adminService.getAllOrders({
          ...(filters.status && { status: filters.status }),
          ...(filters.searchTerm && { search: filters.searchTerm }),
          ...(filters.dateFrom && { dateFrom: filters.dateFrom }),
          ...(filters.dateTo && { dateTo: filters.dateTo })
        });
        if (!vigente) return;
        setOrders(data.orders || []);
        setError('');
      } catch (err) {
        console.error('❌ Error al cargar pedidos:', err?.message);
        if (vigente) setError('Error al cargar los pedidos');
      } finally {
        if (vigente) setLoading(false);
      }
    };

    loadOrders();

    // Cada 30 segundos se actualiza sin quitar la lista de la pantalla
    const pollInterval = setInterval(loadOrders, 30000);
    return () => {
      vigente = false;
      clearInterval(pollInterval);
    };
  }, [filters]);

  const getStatusInfo = (status) => {
    // Usar allStatusOptions para visualización (incluye estados de repartidor)
    return allStatusOptions.find(s => s.value === status) || allStatusOptions[0];
  };

  const handleStatusChange = (order) => {
    setSelectedOrder(order);
    setNewStatus('');
    setStatusNotes('');
    setModalError('');
    setShowStatusModal(true);
  };

  const handleUpdateStatus = async () => {
    if (!selectedOrder || !newStatus) return;

    try {
      setUpdating(true);
      setModalError('');

      const data = await adminService.updateOrderStatus(
        selectedOrder.id,
        newStatus,
        statusNotes
      );

      // Actualizar la orden en la lista
      setOrders(orders.map(order =>
        order.id === selectedOrder.id
          ? { ...order, status: newStatus, payment_status: data.order?.payment_status || order.payment_status }
          : order
      ));

      setShowStatusModal(false);
      setSelectedOrder(null);
      setStatusNotes('');
    } catch (err) {
      console.error('Error al actualizar estado:', err?.message);
      setModalError(err.response?.data?.error || 'Error al actualizar el estado del pedido');
    } finally {
      setUpdating(false);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const clearFilters = () => {
    setFilters({
      status: '',
      searchTerm: '',
      dateFrom: '',
      dateTo: ''
    });
  };

  const formatDate = (dateString) => {
    try {
      if (!dateString) return 'Fecha no disponible';
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return 'Fecha inválida';
      return date.toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (error) {
      console.error('Error al formatear fecha:', error?.message);
      return 'Error en fecha';
    }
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
                {allStatusOptions.map(status => (
                  <option key={status.value} value={status.value}>
                    {status.icon} {status.label}
                  </option>
                ))}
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

          {(filters.status || filters.searchTerm || filters.dateFrom || filters.dateTo) && (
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

                      const statusInfo = getStatusInfo(order.status);
                      const orderId = String(order.id).substring(0, 8).toUpperCase();
                      const orderTotal = parseFloat(order.total || 0).toFixed(2);

                      return (
                        <tr key={order.id} className="order-row">
                          <td className="order-id">#{orderId}</td>
                          <td>
                            <div className="customer-info">
                              <div className="customer-name">{order.user_name || 'Desconocido'}</div>
                              <div className="customer-email">{order.user_email || 'N/A'}</div>
                            </div>
                          </td>
                          <td className="order-date">{formatDate(order.created_at)}</td>
                          <td className="order-items">{order.item_count || 0} item(s)</td>
                          <td className="order-total">
                            ${orderTotal}
                            <div className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 400 }}>
                              {paymentMethod(order).icon} {paymentStatusText(order) || paymentMethod(order).text}
                            </div>
                          </td>
                        <td className="order-address">
                          {order.street && order.city ? (
                            <div className="address-info">
                              <div>{order.street}</div>
                              <div className="text-muted">{order.city}</div>
                            </div>
                          ) : (
                            <span className="text-muted">No especificada</span>
                          )}
                        </td>
                        <td>
                          <span className={`status-badge status-${statusInfo.color}`}>
                            {statusInfo.icon} {statusInfo.label}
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
                              title={canChangeStatus(order) ? 'Cambiar estado' : 'Este pedido ya no se puede cambiar desde aquí'}
                              disabled={!canChangeStatus(order)}
                              style={canChangeStatus(order) ? undefined : { opacity: 0.4, cursor: 'not-allowed' }}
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
                    {statusOptions.filter(status => status.value !== selectedOrder.status).map(status => (
                      <option key={status.value} value={status.value}>
                        {status.icon} {status.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Notas (opcional)</label>
                  <textarea
                    value={statusNotes}
                    onChange={(e) => setStatusNotes(e.target.value)}
                    placeholder="Agregar notas sobre el cambio de estado..."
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
                  disabled={updating || !newStatus}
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
