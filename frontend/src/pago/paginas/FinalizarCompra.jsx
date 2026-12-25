import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { nuevoId } from '../../compartido/utilidades/navegador';
import { Platos } from '../../compartido/componentes/Comanda';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Vacio } from '../../compartido/componentes/Vacio';
import './Carrito.css';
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

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });
  const elegirPago = (metodo) => { setFormData({ ...formData, payment_method: metodo }); setShowPaymentForm(false); };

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
      console.error('Error validando cupón:', error?.message);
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
    if (lastRequest.current.key !== key) lastRequest.current = { key, id: nuevoId() };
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
      setError('Falta la dirección de entrega: escribe la calle y la ciudad');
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

  // El botón está en el resumen y la tarjeta en su paso: se lleva la vista y el teclado hasta ella
  const zonaTarjeta = useRef(null);
  useEffect(() => {
    if (!showPaymentForm || !zonaTarjeta.current) return;
    zonaTarjeta.current.focus({ preventScroll: true });
    zonaTarjeta.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [showPaymentForm]);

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
      <Vacio icono="bolsa" titulo="No hay nada en tu carrito" texto="Agrega algún plato para poder pagar.">
        <Link to="/menu" className="btn btn-primary">Ver restaurantes</Link>
      </Vacio>
    );
  }

  const enPuerta = formData.delivery_option === 'door';
  const direccionNueva = useNewAddress || savedAddresses.length === 0;
  const campo = (nombre, etiqueta, opciones) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`d-${nombre}`}>{etiqueta}</label>
      <input id={`d-${nombre}`} type="text" name={nombre} value={formData[nombre]} onChange={handleChange} className="form-input" {...opciones} />
    </div>
  );
  const lineas = cartItems.map((item) => {
    const unidad = parseFloat(item.price) + (item.extras?.reduce((sum, e) => sum + parseFloat(e.price), 0) || 0);
    return { ...item, unit_price: unidad, subtotal: unidad * item.quantity };
  });

  return (
    <div className="pagina contenedor pagar">
      <Link to="/cart" className="volver"><Icono nombre="atras" /> Tu carrito</Link>
      <header className="pagina-cabeza">
        <div>
          <h1>Finalizar pedido</h1>
          <p>De <strong>{restaurant.name}</strong></p>
        </div>
      </header>

      {error && <Mensaje tipo="error">{error}</Mensaje>}
      <AvisoCotizacion cotizacion={cotizacion} cartItems={cartItems} onQuitar={removeFromCart} />

      <div className="pagar-columnas">
        <div className="pagar-pasos">
          <section>
            <h2>¿Cómo lo quieres?</h2>
            <Opciones nombre="fulfillment" etiqueta="Entrega o retiro" valor={formData.fulfillment} onCambiar={elegir('fulfillment')} opciones={[
              { valor: 'delivery', icono: 'moto', nombre: 'A domicilio', detalle: quote ? `Envío ${dinero(quote.restaurant.delivery_fee)}` : 'Te lo llevamos' },
              { valor: 'pickup', icono: 'tienda', nombre: 'Retiro en el local', detalle: 'Sin costo de envío' }
            ]} />
            {retiro && quote && (
              <p className="form-hint">Retiras en <strong>{[quote.restaurant.address, quote.restaurant.city].filter(Boolean).join(', ') || quote.restaurant.name}</strong>. Al recogerlo te pedirán el PIN de tu pedido.</p>
            )}
          </section>

          <section>
            <h2>¿Para cuándo?</h2>
            <CuandoLlega restaurantId={restaurant.id} valor={scheduledFor} onCambiar={setScheduledFor} retiro={retiro}
              minutos={quote?.estimated_minutes} motivo={quote && !quote.can_order && quote.subtotal >= quote.restaurant.min_order ? quote.reason : null} />
          </section>

          {!retiro && (
            <section>
              <h2>Dirección de entrega</h2>
              {!loadingAddresses && !direccionNueva && (
                <>
                  <div className="opciones pagar-direcciones" role="radiogroup" aria-label="Dirección guardada">
                    {savedAddresses.map((address) => (
                      <label key={address.id} className={`opcion ${selectedAddressId === address.id ? 'active' : ''}`}>
                        <input type="radio" name="address" checked={selectedAddressId === address.id} onChange={() => handleSelectAddress(address.id)} />
                        <Icono nombre="ubicacion" />
                        <span>
                          <strong>{address.street}</strong>
                          <small>{address.city}{address.postal_code && `, ${address.postal_code}`}</small>
                          {address.reference && <small>{address.reference}</small>}
                        </span>
                        {address.is_default && <span className="badge">Principal</span>}
                      </label>
                    ))}
                  </div>
                  <button type="button" className="link-button" onClick={() => {
                    setUseNewAddress(true);
                    setSelectedAddressId(null);
                    setFormData((prev) => ({ ...prev, street: '', city: '', postal_code: '', reference: '' }));
                  }}>Usar nueva dirección</button>
                </>
              )}

              {direccionNueva && (
                <>
                  {savedAddresses.length > 0 && (
                    <button type="button" className="volver" onClick={() => {
                      setUseNewAddress(false);
                      const defaultAddress = savedAddresses.find((addr) => addr.is_default);
                      if (defaultAddress) handleSelectAddress(defaultAddress.id);
                    }}><Icono nombre="atras" /> Volver a mis direcciones</button>
                  )}
                  {campo('street', 'Calle y número', { required: true, autoComplete: 'street-address', placeholder: 'Ej: Av. Principal 123' })}
                  <div className="form-row">
                    {campo('city', 'Ciudad', { required: true, autoComplete: 'address-level2', placeholder: 'Ej: Guayaquil' })}
                    {campo('postal_code', <>Código postal <small>(opcional)</small></>, { autoComplete: 'postal-code' })}
                  </div>
                  {campo('reference', <>Referencia <small>(opcional)</small></>, { placeholder: 'Ej: Casa azul, junto al parque' })}
                </>
              )}

              <h3>¿Cómo te lo entregamos?</h3>
              <Opciones nombre="delivery_option" etiqueta="Opción de entrega" valor={formData.delivery_option} onCambiar={elegir('delivery_option')}
                opciones={Object.entries(ENTREGA).map(([valor, opcion]) => ({ valor, ...opcion }))} />
              {campo('delivery_instructions', <>Instrucciones para el repartidor <small>(opcional)</small></>, { maxLength: 300, placeholder: 'Ej: Timbre del segundo piso' })}
            </section>
          )}

          {!retiro && (
            <section>
              <h2>Propina para el repartidor</h2>
              <SelectorPropina valor={tip} onCambiar={setTip} />
              <p className="form-hint">Opcional. Es toda para quien te lo lleva.</p>
            </section>
          )}

          <section>
            <h2>Notas para el restaurante</h2>
            <textarea name="special_instructions" aria-label="Notas para el restaurante" value={formData.special_instructions} onChange={handleChange} className="form-input" placeholder="Ej: Sin cebolla, sin picante" />
          </section>

          <section>
            <h2>¿Cómo pagas?</h2>
            <Opciones nombre="payment_method" etiqueta="Método de pago" valor={formData.payment_method} onCambiar={elegirPago} opciones={[
              { valor: 'cash', icono: 'efectivo', nombre: 'Efectivo', detalle: enPuerta ? 'No disponible si lo dejan en la puerta' : retiro ? 'Pagas al retirar' : 'Pagas al recibir', desactivada: enPuerta },
              { valor: 'card', icono: 'tarjeta', nombre: 'Tarjeta', detalle: 'Crédito o débito' },
              { valor: 'transfer', icono: 'banco', nombre: 'Transferencia', detalle: 'Bancaria, con comprobante' }
            ]} />
            {showPaymentForm && quote && (
              <div className="pagar-tarjeta" ref={zonaTarjeta} tabIndex={-1} role="group" aria-label="Pago con tarjeta">
                <PagoTarjeta amount={quote.total} onPay={handleCardPayment} onDone={() => goToOrder(paidOrder.current)} />
                <button type="button" onClick={() => { setShowPaymentForm(false); document.querySelector('[name=payment_method]:checked')?.focus(); }} className="btn btn-ghost btn-block">Volver a la información de entrega</button>
              </div>
            )}
          </section>
        </div>

        <aside className="cobro" aria-label="Resumen del pedido">
          <div className="comanda">
            <div className="comanda-papel">
              <h2>Resumen</h2>
              <Platos items={lineas} precios />

              <div>
                {!appliedCoupon ? (
                  <>
                    <label className="form-label" htmlFor="coupon">¿Tienes un cupón?</label>
                    <div className="pagar-cupon">
                      <input id="coupon" type="text" placeholder="Tu código" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} disabled={validatingCoupon} className="form-input" onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()} />
                      <button type="button" onClick={handleApplyCoupon} disabled={validatingCoupon || !couponCode.trim() || !quote} className="btn btn-outline">{validatingCoupon ? 'Validando...' : 'Aplicar'}</button>
                    </div>
                  </>
                ) : (
                  <div className="pagar-aplicado">
                    <Icono nombre="cupon" />
                    <p><strong>{appliedCoupon.code}</strong> {!quote?.coupon ? '' : quote.coupon.free_shipping ? 'Envío gratis' : `−${dinero(quote.discount)}`}</p>
                    <button type="button" onClick={handleRemoveCoupon} className="link-button">Quitar</button>
                  </div>
                )}
                {(couponError || quote?.coupon_error) && <p className="field-error" role="alert">{couponError || `${quote.coupon_error}. No se aplicará.`}</p>}
              </div>

              <ResumenCobro quote={quote} loading={calculando} retiro={retiro} />
              {scheduledFor && <p className="form-hint">Programado para {diaYHora(scheduledFor)}</p>}
              {!showPaymentForm && (
                <button type="button" onClick={handleSubmit} disabled={loading || !listo} className="btn btn-primary btn-lg btn-block">
                  {loading ? 'Enviando tu pedido...' : formData.payment_method === 'cash' ? 'Confirmar pedido' : 'Continuar al pago'}
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default FinalizarCompra;
