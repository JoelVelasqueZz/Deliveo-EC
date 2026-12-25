import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { orderService } from '../api/pedidos';
import { paymentService } from '../../pago/api/pagos';
import { adminService } from '../../administracion/api/administracion';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import PagoTarjeta from '../../pago/componentes/PagoTarjeta';
import FormularioTransferencia from '../../pago/componentes/FormularioTransferencia';
import LineaDeTiempo from '../componentes/LineaDeTiempo';
import PinDeEntrega from '../componentes/PinDeEntrega';
import PropinaPosterior from '../componentes/PropinaPosterior';
import RevisionAdministrador from '../componentes/RevisionAdministrador';
import ResenaPedido from '../componentes/ResenaPedido';
import ReclamoPedido from '../componentes/ReclamoPedido';
import PedirDeNuevo from '../componentes/PedirDeNuevo';
import { paymentMethod, paymentStatusText } from '../utilidades/pago-pedido';
import { estadoPedido, esAnterior, esRetiro, numeroDe, sePuedeCancelar, ENTREGA, QUIEN_CANCELO } from '../utilidades/estado-pedido';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, diaYHora, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import '../../compartido/estilos/paneles.css';
import './DetallePedido.css';

function DetallePedido() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [working, setWorking] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptSeen, setReceiptSeen] = useState(false);
  const { user } = useAuth();
  const { state } = useLocation();
  const [notice, setNotice] = useState(state?.notice || '');

  const isAdmin = user?.role === 'admin';

  const loadOrder = useCallback(async () => {
    try {
      const data = await orderService.getOrderById(id);
      setOrder(data.order);
      setError('');
    } catch (err) {
      console.error('Error al cargar orden:', err?.message);
      setError(err.response?.data?.error || 'Error al cargar el pedido');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setOrder(null);
    setLoading(true);
    setReceiptUrl('');
    setReceiptSeen(false);
  }, [id]);
  useEnVivo(loadOrder, (evento) => evento.order_id === id); // sigue el estado sin recargar la página

  useEffect(() => () => {
    if (receiptUrl) URL.revokeObjectURL(receiptUrl);
  }, [receiptUrl]);

  // Ejecuta una acción sobre el pedido y vuelve a leerlo; si falla, el pedido sigue a la vista
  const runAction = async (action, fallback) => {
    setActionError('');
    setNotice('');
    setWorking(true);
    try {
      await action();
    } catch (err) {
      console.error(fallback, err?.message);
      setActionError(mensajeDe(err, fallback));
    } finally {
      await loadOrder();
      setWorking(false);
    }
  };

  const handleCancelOrder = () => {
    if (window.confirm('¿Cancelar este pedido? No tiene costo mientras el restaurante no lo haya aceptado.')) {
      runAction(() => orderService.cancelOrder(id), 'No se pudo cancelar el pedido');
    }
  };

  const handleConfirmDelivery = () => {
    if (window.confirm('¿Confirmas que recibiste tu pedido?')) {
      runAction(() => orderService.confirmDelivery(id), 'No se pudo confirmar la entrega');
    }
  };

  const handleConfirmPayment = () => {
    if (window.confirm(order.approval_warning || `¿Confirmas que recibiste ${dinero(order.total)} por este pedido?`)) {
      runAction(() => adminService.confirmTransferPayment(id), 'No se pudo confirmar el pago');
    }
  };

  // Las imágenes se ven aquí; el PDF se descarga, porque puede llevar contenido activo
  const handleViewReceipt = async () => {
    setActionError('');
    try {
      const blob = await orderService.getReceipt(id);
      const url = URL.createObjectURL(blob);
      if (blob.type === 'application/pdf') {
        const link = document.createElement('a');
        link.href = url;
        link.download = `comprobante-${id.slice(0, 8)}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        setReceiptUrl(url);
      }
      setReceiptSeen(true);
    } catch (err) {
      console.error('Error al abrir el comprobante:', err?.message);
      setActionError('No se pudo abrir el comprobante');
    }
  };

  if (loading) {
    return (
      <div className="order-detail-loading">
        <div className="loading-spinner loading-spinner-primary loading-spinner-xl"></div>
        <p className="text-lg text-muted mt-4">Cargando detalles del pedido...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="order-detail-error">
        <div className="error-content">
          <div className="error-icon">😔</div>
          <h2 className="heading-2">{error || 'Pedido no encontrado'}</h2>
          <p className="text-lg text-muted mb-6">
            No pudimos cargar los detalles de tu pedido
          </p>
          <Link to="/orders">
            <button className="btn btn-primary btn-lg hover-lift">
              Ver Mis Pedidos
            </button>
          </Link>
        </div>
      </div>
    );
  }

  const estado = estadoPedido(order.status);
  const retiro = esRetiro(order);
  const isOwner = !isAdmin || order.user_id === user.id; // a los demás el servidor solo les da los suyos
  const awaitingPayment = order.status === 'pending' && !['completed', 'refunded'].includes(order.payment_status) && !(order.scheduled_for && new Date(order.scheduled_for) < new Date());
  const discount = parseFloat(order.discount_amount || 0);

  return (
    <div className="order-detail-page">
      <div className="container container-6xl">
        {/* Back Button */}
        <div className="back-navigation animate-fade-in">
          <button
            onClick={() => navigate(isAdmin && !isOwner ? '/admin/orders' : '/orders')}
            className="btn btn-ghost hover-grow"
          >
            {isAdmin && !isOwner ? '← Volver a Gestión de Pedidos' : '← Volver a Mis Pedidos'}
          </button>
        </div>

        {(actionError || notice || error) && (
          <div className="alert alert-error animate-shake" role="alert">
            <span>⚠️</span>
            <p>{actionError || notice || error}</p>
          </div>
        )}

        {/* Order Header */}
        <div className="order-detail-header animate-fade-in-up">
          <div className="header-content">
            <div className="header-info">
              <h1 className="heading-1">
                Pedido {numeroDe(order)}
              </h1>
              <p className="order-date-detail text-muted">
                📅 Realizado el {fechaYHora(order.created_at)}
              </p>
              {order.restaurant_name && <p className="order-restaurant">🏪 <Link to={`/restaurants/${order.restaurant_id}`}>{order.restaurant_name}</Link></p>}
            </div>
            <div className="header-status">
              <span className={`badge ${estado.clase} badge-lg badge-dot animate-status-update`}>
                {estado.emoji} {estado.texto}
              </span>
            </div>
          </div>
        </div>

        {order.status === 'cancelled' && (order.cancel_reason || order.cancelled_by) && (
          <div className="alert alert-warning" role="status">
            <span>❌</span>
            <p>Lo canceló {QUIEN_CANCELO[order.cancelled_by] ?? 'el sistema'}{order.cancel_reason ? <>: <strong>{order.cancel_reason}</strong></> : '.'} {['refunded', 'refund_pending'].includes(order.payment_status) && 'Tu dinero se devuelve completo.'}</p>
          </div>
        )}
        {order.scheduled_for && !['delivered', 'cancelled'].includes(order.status) && (
          <div className="alert alert-info" role="status"><span>🗓️</span><p>Programado para <strong>{diaYHora(order.scheduled_for)}</strong></p></div>
        )}
        {!order.scheduled_for && order.estimated_delivery && ['preparing', 'ready', 'delivering'].includes(order.status) && (
          <div className="alert alert-info" role="status"><span>⏱️</span><p>{retiro ? 'Estará listo' : 'Llega'} aproximadamente <strong>{diaYHora(retiro ? order.estimated_ready_at : order.estimated_delivery)}</strong></p></div>
        )}
        {isOwner && <PinDeEntrega order={order} ocupado={working} onRenovar={() => runAction(() => orderService.renewPin(id), 'No se pudo generar otro PIN')} />}

        {/* Admin Info Section */}
        {isAdmin && order.user_name && (
          <div className="admin-info animate-fade-in-up animate-delay-1">
            <h3>📊 Información del Cliente</h3>
            <div className="admin-info-grid">
              <div className="admin-info-item">
                <span className="admin-info-label">Nombre:</span>
                <span className="admin-info-value">{order.user_name}</span>
              </div>
              <div className="admin-info-item">
                <span className="admin-info-label">Email:</span>
                <span className="admin-info-value">{order.user_email}</span>
              </div>
              <div className="admin-info-item">
                <span className="admin-info-label">ID de Usuario:</span>
                <span className="admin-info-value">{order.user_id}</span>
              </div>
            </div>
          </div>
        )}

        {/* Order Content Grid */}
        <div className="order-detail-grid">
          {/* Left Column - Order Items */}
          <div className="order-items-section animate-fade-in-up animate-delay-1">
            <div className="section-card card card-elevated">
              <h2 className="section-title">
                🛒 Productos del Pedido
              </h2>

              <div className="items-list">
                {order.items && order.items.length > 0 ? (
                  order.items.map((item, index) => (
                    <div key={index} className="order-item">
                      <div className="item-details">
                        <div className="item-header">
                          <h3 className="item-name">{item.product_name}</h3>
                          <span className="item-quantity">x{item.quantity}</span>
                        </div>

                        {/* Mostrar extras si existen */}
                        {item.extras && item.extras.length > 0 && (
                          <div className="item-extras">
                            <span className="extras-label">Extras:</span>
                            <ul className="extras-list">
                              {item.extras.map((extra, i) => (
                                <li key={i}>
                                  {extra.name} (+${parseFloat(extra.price).toFixed(2)})
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <div className="item-pricing">
                        <p className="item-unit-price text-muted">
                          ${parseFloat(item.unit_price).toFixed(2)} c/u
                        </p>
                        <p className="item-total">
                          ${parseFloat(item.subtotal).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-muted">No hay productos en este pedido</p>
                )}
              </div>

              {/* Order Summary */}
              <div className="order-summary">
                <div className="summary-row">
                  <span className="summary-label">Subtotal:</span>
                  <span className="summary-value">${parseFloat(order.subtotal).toFixed(2)}</span>
                </div>
                {discount > 0 && (
                  <div className="summary-row">
                    <span className="summary-label">Descuento:</span>
                    <span className="summary-value">-${discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="summary-row">
                  <span className="summary-label">IVA:</span>
                  <span className="summary-value">{dinero(order.tax)}</span>
                </div>
                {!retiro && (
                  <div className="summary-row">
                    <span className="summary-label">Envío:</span>
                    <span className="summary-value">{dinero(order.delivery_fee)}</span>
                  </div>
                )}
                {Number(order.tip_amount) > 0 && (
                  <div className="summary-row">
                    <span className="summary-label">Propina:</span>
                    <span className="summary-value">{dinero(order.tip_amount)}</span>
                  </div>
                )}
                <div className="summary-row summary-total">
                  <span className="summary-label">Total:</span>
                  <span className="summary-value text-gradient">
                    ${parseFloat(order.total).toFixed(2)}
                  </span>
                </div>
                {Number(order.tip_after_amount) > 0 && <p className="form-hint">💛 Después de la entrega dejaste {dinero(order.tip_after_amount)} de propina, con tarjeta.</p>}
              </div>
            </div>

            <ResenaPedido order={order} puedeCalificar={isOwner} onGuardada={loadOrder} />
            {isOwner && <PropinaPosterior order={order} onPagada={loadOrder} />}
            <ReclamoPedido order={order} puedeReclamar={isOwner} onCambio={loadOrder} />
            {isAdmin && <RevisionAdministrador order={order} ocupado={working} onDevolver={(result) => runAction(() => adminService.refundOrder(id, result), 'No se pudo guardar')} />}

            {/* Pagar el pedido: el reintento usa este mismo pedido */}
            {isOwner && awaitingPayment && order.payment_method === 'card' && (
              <div className="section-card card card-elevated">
                <h2 className="section-title">💳 Completa el pago</h2>
                <PagoTarjeta
                  amount={parseFloat(order.total)}
                  onPay={(card) => {
                    setNotice('');
                    return paymentService.processPayment({ order_id: order.id, payment_method: 'card', ...card });
                  }}
                  onDone={loadOrder}
                />
              </div>
            )}
            {isOwner && awaitingPayment && order.payment_method === 'transfer' && (
              <div>
                <FormularioTransferencia
                  amount={parseFloat(order.total)}
                  orderId={order.id}
                  hasReceipt={order.has_receipt}
                  onUploaded={loadOrder}
                />
              </div>
            )}
          </div>

          {/* Right Column - Order Info */}
          <div className="order-info-section">
            {/* Delivery Address */}
            <div className="info-card card card-elevated animate-fade-in-up animate-delay-2">
              <h2 className="section-title">
                {retiro ? '🏪 Retiro en el local' : '📍 Dirección de Entrega'}
              </h2>
              <div className="info-content">
                {retiro ? (
                  <p className="info-line">{order.restaurant_name}{order.restaurant_address ? `, ${order.restaurant_address}` : ''}</p>
                ) : order.street && order.city ? (
                  <>
                    <p className="info-line">
                      <strong>Calle:</strong> {order.street}
                    </p>
                    <p className="info-line">
                      <strong>Ciudad:</strong> {order.city}
                    </p>
                    {order.postal_code && (
                      <p className="info-line">
                        <strong>Código Postal:</strong> {order.postal_code}
                      </p>
                    )}
                    {order.reference && (
                      <p className="info-line">
                        <strong>Referencia:</strong> {order.reference}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-muted">Dirección no especificada</p>
                )}
                {order.delivery_option && <p className="info-line"><strong>Entrega:</strong> {ENTREGA[order.delivery_option].emoji} {ENTREGA[order.delivery_option].nombre}</p>}
                {order.delivery_instructions && <p className="info-line"><strong>Para el repartidor:</strong> {order.delivery_instructions}</p>}
              </div>
            </div>

            {/* Payment Method */}
            <div className="info-card card card-elevated animate-fade-in-up animate-delay-3">
              <h2 className="section-title">
                💳 Método de Pago
              </h2>
              <div className="info-content">
                <div className="payment-method">
                  <span className="payment-icon">
                    {paymentMethod(order).icon}
                  </span>
                  <span className="payment-text">
                    {paymentMethod(order).text}
                  </span>
                </div>
                {paymentStatusText(order) && (
                  <p className="info-line">
                    <strong>Estado del pago:</strong> {paymentStatusText(order)}
                  </p>
                )}
                {order.has_receipt && (
                  <button onClick={handleViewReceipt} className="btn btn-outline btn-sm">
                    📎 Ver comprobante
                  </button>
                )}
                {receiptUrl && (
                  <img src={receiptUrl} alt="Comprobante de pago" style={{ maxWidth: '100%', marginTop: '1rem', borderRadius: '8px' }} />
                )}
                {isAdmin && awaitingPayment && order.payment_method === 'transfer' && (
                  order.has_receipt ? (
                    <>
                      <button
                        onClick={handleConfirmPayment}
                        disabled={working || !receiptSeen}
                        className="btn btn-success btn-block"
                        style={{ marginTop: '1rem' }}
                      >
                        ✅ Confirmar pago recibido
                      </button>
                      {order.approval_warning && <p className="form-hint">⚠️ {order.approval_warning}</p>}
                      {!receiptSeen && <p className="text-sm text-muted mt-2">Abre el comprobante antes de confirmar</p>}
                    </>
                  ) : (
                    <p className="text-sm text-muted mt-2">El cliente todavía no ha subido el comprobante</p>
                  )
                )}
              </div>
            </div>

            {/* Special Instructions */}
            {order.special_instructions && (
              <div className="info-card card card-elevated animate-fade-in-up animate-delay-4">
                <h2 className="section-title">
                  📝 Notas para el restaurante
                </h2>
                <div className="info-content">
                  <p className="special-instructions">{order.special_instructions}</p>
                </div>
              </div>
            )}

            {/* Order Timeline */}
            <div className="info-card card card-elevated animate-fade-in-up animate-delay-5">
              <h2 className="section-title">
                📊 Estado del Pedido
              </h2>
              <div className="info-content">
                <LineaDeTiempo order={order} />

                {/* Información del repartidor cuando esté asignado */}
                {order.status === 'ready' && order.delivery_person_id && (
                  <div className="delivery-person-info" style={{ marginTop: '1.5rem', padding: '1rem', backgroundColor: '#f3f4f6', borderRadius: '0.5rem' }}>
                    <p className="info-text" style={{ margin: '0', fontSize: '0.95rem' }}>
                      🚚 <strong>Repartidor asignado:</strong> {order.delivery_person_name || 'Asignado'}
                    </p>
                  </div>
                )}

                {order.status === 'delivering' && (
                  <div className="delivery-person-info" style={{ marginTop: '1.5rem', padding: '1rem', backgroundColor: '#ecfdf5', borderRadius: '0.5rem', border: '1px solid #10b981' }}>
                    <p className="info-text" style={{ margin: '0 0 0.5rem 0', fontSize: '0.95rem' }}>
                      🚚 <strong>Tu repartidor:</strong> {order.delivery_person_name || 'En camino'}
                    </p>
                    {order.delivery_person_phone && (
                      <p className="info-text" style={{ margin: '0', fontSize: '0.95rem' }}>
                        📞 {order.delivery_person_phone}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            {isOwner && <PedirDeNuevo order={order} className="btn btn-primary btn-block" />}
            {isOwner && sePuedeCancelar(order) && (
              <div className="cancel-order-section animate-fade-in-up animate-delay-6">
                <button
                  onClick={handleCancelOrder}
                  disabled={working}
                  className="btn btn-danger btn-block hover-shrink"
                >
                  ❌ Cancelar Pedido
                </button>
              </div>
            )}

            {/* Confirm Delivery Button */}
            {isOwner && esAnterior(order) && order.status === 'delivering' && (
              <div className="confirm-delivery-section animate-fade-in-up animate-delay-6">
                <button
                  onClick={handleConfirmDelivery}
                  disabled={working}
                  className="btn btn-success btn-block hover-lift"
                >
                  ✅ Confirmar Entrega
                </button>
                <p className="text-sm text-muted mt-2" style={{ textAlign: 'center' }}>
                  Haz clic cuando hayas recibido tu pedido
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default DetallePedido;
