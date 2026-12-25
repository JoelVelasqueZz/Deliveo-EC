import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../../compartido/contexto/ContextoCarrito';
import { orderService } from '../../pedidos/api/pedidos';
import { paymentService } from '../api/pagos';
import addressService from '../../cuenta/api/direcciones';
import couponService from '../../menu/api/cupones';
import PagoTarjeta from '../componentes/PagoTarjeta';
import Opciones from '../componentes/Opciones';
import CuandoLlega from '../componentes/CuandoLlega';
import SelectorPropina from '../componentes/SelectorPropina';
import ResumenCobro from '../componentes/ResumenCobro';
import AvisoCotizacion from '../componentes/AvisoCotizacion';
import { useCotizacion, lineasDe } from '../hooks/useCotizacion';
import { ENTREGA } from '../../pedidos/utilidades/estado-pedido';
import { dinero, diaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import './FinalizarCompra.css';

function FinalizarCompra() {
  const { cartItems, restaurant, removeFromCart, clearCart } = useCart();
  const navigate = useNavigate();
  const enviando = useRef(false); // evita dos pedidos con un doble clic

  // Cargar direcciones guardadas
  useEffect(() => {
    const loadAddresses = async () => {
      try {
        setLoadingAddresses(true);
        const response = await addressService.getAddresses();
        setSavedAddresses(response.addresses || []);

        // Si hay una dirección predeterminada, seleccionarla automáticamente
        const defaultAddress = response.addresses?.find(addr => addr.is_default);
        if (defaultAddress) {
          setSelectedAddressId(defaultAddress.id);
          setFormData(prev => ({
            ...prev,
            street: defaultAddress.street,
            city: defaultAddress.city,
            postal_code: defaultAddress.postal_code || '',
            reference: defaultAddress.reference || ''
          }));
        } else if (response.addresses && response.addresses.length === 0) {
          // Si no hay direcciones guardadas, mostrar el formulario de nueva dirección
          setUseNewAddress(true);
        }
      } catch (err) {
        console.error('Error al cargar direcciones:', err?.message);
        // Si hay error, permitir ingresar dirección manualmente
        setUseNewAddress(true);
      } finally {
        setLoadingAddresses(false);
      }
    };

    loadAddresses();
  }, []);

  const [formData, setFormData] = useState({
    street: '',
    city: '',
    postal_code: '',
    reference: '',
    payment_method: 'cash',
    special_instructions: '',
    fulfillment: 'delivery',
    delivery_option: 'hand',
    delivery_instructions: ''
  });
  const [scheduledFor, setScheduledFor] = useState(null); // null: lo antes posible
  const [tip, setTip] = useState(0);
  const retiro = formData.fulfillment === 'pickup';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPaymentForm, setShowPaymentForm] = useState(false);

  // Estados para direcciones guardadas
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [useNewAddress, setUseNewAddress] = useState(false);
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  // Estados para cupones
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const cotizacion = useCotizacion({
    fulfillment: formData.fulfillment, tip: retiro ? 0 : tip,
    ...(scheduledFor && { scheduled_for: scheduledFor }), ...(appliedCoupon && { couponId: appliedCoupon.id })
  });
  const { quote, loading: calculando } = cotizacion;
  const listo = quote?.can_order && !calculando;

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    if (e.target.name === 'payment_method') setShowPaymentForm(false);
  };

  const elegir = (campo) => (valor) => setFormData((prev) => ({
    ...prev, [campo]: valor,
    // En la puerta no hay a quién cobrar en efectivo
    ...(campo === 'delivery_option' && valor === 'door' && prev.payment_method === 'cash' && { payment_method: 'card' }),
    ...(campo === 'fulfillment' && valor === 'pickup' && { delivery_option: 'hand' })
  }));

  // Manejar selección de dirección guardada
  const handleSelectAddress = (addressId) => {
    const address = savedAddresses.find(addr => addr.id === addressId);
    if (address) {
      setSelectedAddressId(addressId);
      setFormData(prev => ({
        ...prev,
        street: address.street,
        city: address.city,
        postal_code: address.postal_code || '',
        reference: address.reference || ''
      }));
      setUseNewAddress(false);
    }
  };

  // Función para aplicar cupón
  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) {
      setCouponError('Ingresa un código de cupón');
      return;
    }

    try {
      setValidatingCoupon(true);
      setCouponError('');

      const { coupon } = await couponService.validateCoupon(couponCode, {
        subtotal: quote.subtotal, restaurantId: restaurant.id, fulfillment: formData.fulfillment
      });
      setAppliedCoupon(coupon);
    } catch (error) {
      console.error('❌ Error validando cupón:', error?.message);
      setCouponError(error.response?.data?.error || 'Cupón no válido');
      setAppliedCoupon(null);
    } finally {
      setValidatingCoupon(false);
    }
  };

  // Función para remover cupón
  const handleRemoveCoupon = () => {
    setCouponCode('');
    setAppliedCoupon(null);
    setCouponError('');
  };

  // Si la respuesta se pierde y se vuelve a intentar, el servidor reconoce el mismo pedido por su
  // request_id y no crea otro. Al cambiar algo del pedido, el identificador también cambia.
  const lastRequest = useRef({});
  const createOrder = async () => {
    const content = {
      items: lineasDe(cartItems),
      fulfillment: formData.fulfillment,
      ...(!retiro && {
        delivery_address: {
          street: formData.street.trim(),
          city: formData.city.trim(),
          postal_code: formData.postal_code,
          reference: formData.reference
        },
        delivery_option: formData.delivery_option,
        delivery_instructions: formData.delivery_instructions,
        tip
      }),
      ...(scheduledFor && { scheduled_for: scheduledFor }),
      payment_method: formData.payment_method,
      special_instructions: formData.special_instructions,
      couponId: quote.coupon?.id
    };
    const key = JSON.stringify(content);
    if (lastRequest.current.key !== key) lastRequest.current = { key, id: crypto.randomUUID?.() };
    try {
      // El total que está en pantalla: si ya no es ese, el servidor no crea el pedido y lo avisa
      const { order } = await orderService.createOrder({ ...content, request_id: lastRequest.current.id, expected_total: quote.total });
      return order;
    } catch (err) {
      if ([400, 409].includes(err.response?.status)) cotizacion.refrescar();
      throw err;
    }
  };

  // Una vez creado, el pedido sigue en su propia página: así nunca se crea dos veces
  const goToOrder = (order, notice) => {
    clearCart();
    navigate(`/orders/${order.id}`, { state: notice ? { notice } : null });
  };

  const handleSubmit = async () => {
    setError('');

    if (!retiro && (!formData.street.trim() || !formData.city.trim())) {
      setError('Por favor completa la dirección de entrega (Calle y Ciudad son requeridos)');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (formData.payment_method === 'card') {
      setShowPaymentForm(true);
      return;
    }

    if (enviando.current) return;
    enviando.current = true;
    setLoading(true);
    try {
      const order = await createOrder();
      if (formData.payment_method === 'cash') {
        // El pedido ya existe: si solo falla el registro del cobro, se paga igual al entregar
        await paymentService.processPayment({ order_id: order.id, payment_method: 'cash' })
          .catch((err) => console.error('No se registró el cobro en efectivo:', err?.message));
      }
      goToOrder(order);
    } catch (err) {
      console.error('Error al procesar pedido:', err?.message);
      setError(mensajeDe(err, 'Error al procesar el pedido'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      enviando.current = false;
      setLoading(false);
    }
  };

  const paidOrder = useRef(null);
  const handleCardPayment = async (card) => {
    const order = await createOrder(); // si falla, el formulario muestra el motivo y no hay pedido
    try {
      await paymentService.processPayment({ order_id: order.id, payment_method: 'card', ...card });
      paidOrder.current = order;
    } catch (err) {
      console.error('Pago con tarjeta no aprobado:', err?.message);
      const reason = err.response?.data?.error || 'No se pudo procesar el pago';
      goToOrder(order, `${reason.replace(/\.$/, '')}. Tu pedido está guardado: puedes intentar el pago de nuevo aquí.`);
      throw err;
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="checkout-empty">
        <div className="empty-state animate-scale-in">
          <div className="empty-icon">🛒</div>
          <h2 className="heading-2">No hay productos en el carrito</h2>
          <p className="text-lg text-muted mb-6">
            Agrega productos desde el menú para continuar
          </p>
          <button
            onClick={() => navigate('/menu')}
            className="btn btn-primary btn-lg hover-lift"
          >
            🍕 Ir al Menú
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div className="container container-7xl">
        {/* Header */}
        <div className="checkout-header animate-fade-in-up">
          <h1 className="heading-1">🛍️ Finalizar Pedido</h1>
          <p className="text-lg text-muted">Tu pedido de <strong>{restaurant.name}</strong></p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="alert alert-error animate-shake">
            <span>⚠️</span>
            <p>{error}</p>
          </div>
        )}

        <AvisoCotizacion cotizacion={cotizacion} cartItems={cartItems} onQuitar={removeFromCart} />

        {/* Main Layout */}
        <div className="checkout-layout">
          {/* Form Section */}
          <div className="checkout-form-section">
            <div className="checkout-form animate-fade-in-up animate-delay-1">
              <div className="form-section card">
                <h2 className="form-section-title heading-4">
                  <span className="section-icon">🛵</span>
                  ¿Cómo lo quieres?
                </h2>
                <Opciones nombre="fulfillment" etiqueta="Entrega o retiro" valor={formData.fulfillment} onCambiar={elegir('fulfillment')} opciones={[
                  { valor: 'delivery', emoji: '🛵', nombre: 'A domicilio', detalle: quote ? `Envío ${dinero(quote.restaurant.delivery_fee)}` : 'Te lo llevamos' },
                  { valor: 'pickup', emoji: '🏪', nombre: 'Retiro en el local', detalle: 'Sin costo de envío' }
                ]} />
                {retiro && quote && (
                  <p className="form-hint">📍 Retiras en <strong>{[quote.restaurant.address, quote.restaurant.city].filter(Boolean).join(', ') || quote.restaurant.name}</strong>. Al recogerlo te pedirán el PIN de tu pedido.</p>
                )}
              </div>

              <div className="form-section card">
                <h2 className="form-section-title heading-4">
                  <span className="section-icon">🕒</span>
                  ¿Para cuándo?
                </h2>
                <CuandoLlega restaurantId={restaurant.id} valor={scheduledFor} onCambiar={setScheduledFor} retiro={retiro}
                  minutos={quote?.estimated_minutes} motivo={quote && !quote.can_order && quote.subtotal >= quote.restaurant.min_order ? quote.reason : null} />
              </div>

              {/* Address Section */}
              {!retiro && (
              <div className="form-section card">
                <h2 className="form-section-title heading-4">
                  <span className="section-icon">📍</span>
                  Dirección de Entrega
                </h2>

                {/* Direcciones guardadas */}
                {!loadingAddresses && savedAddresses.length > 0 && !useNewAddress && (
                  <div className="saved-addresses-section">
                    <label className="label">Selecciona una dirección guardada:</label>
                    <div className="saved-addresses-grid">
                      {savedAddresses.map((address) => (
                        <div
                          key={address.id}
                          onClick={() => handleSelectAddress(address.id)}
                          className={`saved-address-option ${selectedAddressId === address.id ? 'selected' : ''}`}
                        >
                          {address.is_default && (
                            <span className="default-badge-small">⭐ Predeterminada</span>
                          )}
                          <div className="address-details-compact">
                            <p className="address-street-compact">{address.street}</p>
                            <p className="address-city-compact">
                              {address.city}
                              {address.postal_code && `, ${address.postal_code}`}
                            </p>
                            {address.reference && (
                              <p className="address-reference-compact">{address.reference}</p>
                            )}
                          </div>
                          {selectedAddressId === address.id && (
                            <div className="selected-indicator">✓</div>
                          )}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUseNewAddress(true);
                        setSelectedAddressId(null);
                        setFormData(prev => ({
                          ...prev,
                          street: '',
                          city: '',
                          postal_code: '',
                          reference: ''
                        }));
                      }}
                      className="btn btn-outline-secondary btn-sm mt-3"
                    >
                      + Usar nueva dirección
                    </button>
                  </div>
                )}

                {/* Formulario de nueva dirección */}
                {(useNewAddress || savedAddresses.length === 0) && (
                  <>
                    {savedAddresses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUseNewAddress(false);
                          // Seleccionar la dirección predeterminada si existe
                          const defaultAddress = savedAddresses.find(addr => addr.is_default);
                          if (defaultAddress) {
                            handleSelectAddress(defaultAddress.id);
                          }
                        }}
                        className="btn btn-ghost btn-sm mb-3"
                      >
                        ← Volver a direcciones guardadas
                      </button>
                    )}

                    <div className="form-group">
                      <label className="label">Calle / Dirección *</label>
                      <input
                        type="text"
                        name="street"
                        value={formData.street}
                        onChange={handleChange}
                        required
                        className="input input-lg"
                        placeholder="Ej: Av. Principal 123"
                      />
                    </div>
                  </>
                )}

                {(useNewAddress || savedAddresses.length === 0) && (
                  <>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="label">Ciudad *</label>
                        <input
                          type="text"
                          name="city"
                          value={formData.city}
                          onChange={handleChange}
                          required
                          className="input input-lg"
                          placeholder="Ej: Guayaquil"
                        />
                      </div>

                      <div className="form-group">
                        <label className="label">Código Postal</label>
                        <input
                          type="text"
                          name="postal_code"
                          value={formData.postal_code}
                          onChange={handleChange}
                          className="input input-lg"
                          placeholder="Opcional"
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="label">Referencia</label>
                      <input
                        type="text"
                        name="reference"
                        value={formData.reference}
                        onChange={handleChange}
                        className="input input-lg"
                        placeholder="Ej: Casa azul, junto al parque"
                      />
                      <p className="helper-text">
                        Ayúdanos a encontrar tu ubicación más fácil
                      </p>
                    </div>
                  </>
                )}

                <p className="label delivery-option-label">¿Cómo te lo entregamos?</p>
                <Opciones nombre="delivery_option" etiqueta="Opción de entrega" valor={formData.delivery_option} onCambiar={elegir('delivery_option')}
                  opciones={Object.entries(ENTREGA).map(([valor, opcion]) => ({ valor, ...opcion }))} />
                <div className="form-group">
                  <label className="label" htmlFor="delivery_instructions">Instrucciones para el repartidor</label>
                  <input id="delivery_instructions" name="delivery_instructions" className="input input-lg" maxLength={300} placeholder="Ej: Timbre del segundo piso"
                    value={formData.delivery_instructions} onChange={handleChange} />
                  <p className="helper-text">Opcional. Solo las ve el repartidor que acepta tu pedido</p>
                </div>
              </div>
              )}

              {!retiro && (
                <div className="form-section card">
                  <h2 className="form-section-title heading-4">
                    <span className="section-icon">💛</span>
                    Propina para el repartidor
                  </h2>
                  <SelectorPropina valor={tip} onCambiar={setTip} />
                  <p className="helper-text">Opcional. Es toda para quien te lo lleva</p>
                </div>
              )}

              {/* Payment Section */}
              <div className="form-section card">
                <h2 className="form-section-title heading-4">
                  <span className="section-icon">💳</span>
                  Método de Pago
                </h2>

                <div className="payment-methods">
                  <label className={`payment-option ${formData.payment_method === 'cash' ? 'active' : ''} ${formData.delivery_option === 'door' ? 'disabled' : ''}`}>
                    <input
                      type="radio"
                      name="payment_method"
                      value="cash"
                      checked={formData.payment_method === 'cash'}
                      disabled={formData.delivery_option === 'door'}
                      onChange={handleChange}
                      className="radio"
                    />
                    <div className="payment-info">
                      <span className="payment-icon">💵</span>
                      <div className="payment-details">
                        <span className="payment-name">Efectivo</span>
                        <span className="payment-desc">{formData.delivery_option === 'door' ? 'No disponible si lo dejan en la puerta' : retiro ? 'Pagas al retirar' : 'Pago contra entrega'}</span>
                      </div>
                    </div>
                  </label>

                  <label className={`payment-option ${formData.payment_method === 'card' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="payment_method"
                      value="card"
                      checked={formData.payment_method === 'card'}
                      onChange={handleChange}
                      className="radio"
                    />
                    <div className="payment-info">
                      <span className="payment-icon">💳</span>
                      <div className="payment-details">
                        <span className="payment-name">Tarjeta</span>
                        <span className="payment-desc">Crédito / Débito</span>
                      </div>
                    </div>
                  </label>

                  <label className={`payment-option ${formData.payment_method === 'transfer' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="payment_method"
                      value="transfer"
                      checked={formData.payment_method === 'transfer'}
                      onChange={handleChange}
                      className="radio"
                    />
                    <div className="payment-info">
                      <span className="payment-icon">📱</span>
                      <div className="payment-details">
                        <span className="payment-name">Transferencia</span>
                        <span className="payment-desc">Bancaria, con comprobante</span>
                      </div>
                    </div>
                  </label>
                </div>

                {/* Mostrar formularios de pago según el método seleccionado */}
                {showPaymentForm && quote && (
                  <PagoTarjeta
                    amount={quote.total}
                    onPay={handleCardPayment}
                    onDone={() => goToOrder(paidOrder.current)}
                  />
                )}
              </div>

              {/* Special Instructions */}
              <div className="form-section card">
                <h2 className="form-section-title heading-4">
                  <span className="section-icon">📝</span>
                  Notas para el restaurante
                </h2>

                <div className="form-group">
                  <textarea
                    name="special_instructions"
                    value={formData.special_instructions}
                    onChange={handleChange}
                    className="input textarea"
                    placeholder="Ej: Sin cebolla, sin picante, etc."
                  />
                  <p className="helper-text">
                    Opcional - Indica si tienes alguna preferencia
                  </p>
                </div>
              </div>

              {/* Submit Button - Solo mostrar si no hay formulario de pago activo */}
              {!showPaymentForm && (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading || !listo}
                  className="btn btn-success btn-xl btn-block hover-lift"
                >
                  {loading ? (
                    <>
                      <span className="loading-spinner"></span>
                      Procesando pedido...
                    </>
                  ) : (
                    <>✓ {formData.payment_method === 'cash' ? 'Confirmar Pedido' : 'Continuar al Pago'}</>
                  )}
                </button>
              )}

              {/* Botón para volver si está en el formulario de pago */}
              {showPaymentForm && (
                <button
                  type="button"
                  onClick={() => setShowPaymentForm(false)}
                  className="btn btn-ghost btn-block"
                >
                  ← Volver a la información de entrega
                </button>
              )}
            </div>
          </div>

          {/* Summary Section */}
          <div className="checkout-summary-section">
            <div className="summary-sticky animate-fade-in-up animate-delay-2">
              <div className="summary-card card card-elevated">
                <h3 className="summary-title heading-4">Resumen del Pedido</h3>

                {/* Items List */}
                <div className="summary-items">
                  {cartItems.map((item) => (
                    <div key={item.cartItemId} className="summary-item">
                      <div className="item-header">
                        <span className="item-quantity">{item.quantity}x</span>
                        <span className="item-name">{item.name}</span>
                        <span className="item-price">
                          ${((parseFloat(item.price) + (item.extras?.reduce((sum, e) => sum + parseFloat(e.price), 0) || 0)) * item.quantity).toFixed(2)}
                        </span>
                      </div>
                      {item.extras && item.extras.length > 0 && (
                        <div className="item-extras">
                          {item.extras.map((extra) => (
                            <span key={extra.id} className="extra-tag">
                              + {extra.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="summary-divider"></div>

                {/* Sección de Cupones */}
                <div className="coupon-section">
                  <h4>🎟️ ¿Tienes un cupón?</h4>

                  {!appliedCoupon ? (
                    <div className="coupon-input-group">
                      <input
                        type="text"
                        placeholder="Ingresa tu código"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        disabled={validatingCoupon}
                        className="coupon-input"
                        onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                      />
                      <button
                        onClick={handleApplyCoupon}
                        disabled={validatingCoupon || !couponCode.trim() || !quote}
                        className="apply-coupon-btn"
                      >
                        {validatingCoupon ? 'Validando...' : 'Aplicar'}
                      </button>
                    </div>
                  ) : (
                    <div className="applied-coupon">
                      <div className="coupon-info">
                        <span className="coupon-badge">✅ {appliedCoupon.code}</span>
                        <span className="coupon-savings">{!quote?.coupon ? '' : quote.coupon.free_shipping ? 'Envío gratis' : `-${dinero(quote.discount)}`}</span>
                      </div>
                      <button onClick={handleRemoveCoupon} className="remove-coupon-btn">
                        ✕ Quitar
                      </button>
                    </div>
                  )}

                  {(couponError || quote?.coupon_error) && (
                    <div className="coupon-error">
                      ⚠️ {couponError || `${quote.coupon_error}. No se aplicará.`}
                    </div>
                  )}
                </div>

                <div className="summary-divider"></div>

                <ResumenCobro quote={quote} loading={calculando} retiro={retiro} />
                {scheduledFor && <p className="form-hint">🗓️ Programado para {diaYHora(scheduledFor)}</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FinalizarCompra;
