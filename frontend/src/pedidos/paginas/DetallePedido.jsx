import { useState, useEffect, useCallback } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { orderService } from '../api/pedidos';
import { paymentService } from '../../pago/api/pagos';
import { adminService } from '../../administracion/api/administracion';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import PagoTarjeta from '../../pago/componentes/PagoTarjeta';
import FormularioTransferencia from '../../pago/componentes/FormularioTransferencia';
import LineaDeTiempo from '../componentes/LineaDeTiempo';
import PinDeEntrega, { tienePin } from '../componentes/PinDeEntrega';
import PropinaPosterior from '../componentes/PropinaPosterior';
import RevisionAdministrador from '../componentes/RevisionAdministrador';
import ResenaPedido from '../componentes/ResenaPedido';
import ReclamoPedido from '../componentes/ReclamoPedido';
import PedirDeNuevo from '../componentes/PedirDeNuevo';
import Comanda, { Nota, Platos } from '../../compartido/componentes/Comanda';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import { paymentMethod, paymentStatusText } from '../utilidades/pago-pedido';
import { esAnterior, esRetiro, sePuedeCancelar, ENTREGA, QUIEN_CANCELO } from '../utilidades/estado-pedido';
import { preguntar } from '../../compartido/utilidades/avisos';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, diaYHora, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import './DetallePedido.css';

// Lo primero que se quiere saber al abrir un pedido, dicho como lo diría una persona
const TITULARES = {
  pending: 'Falta el pago', scheduled: 'Tu pedido está programado', placed: 'Esperando al restaurante', confirmed: 'Pedido confirmado', preparing: 'Lo están preparando',
  ready: 'Ya está listo', delivering: 'Va en camino', delivered: 'Pedido entregado', cancelled: 'Pedido cancelado'
};
// Lo mismo para quien no hizo el pedido
const TITULARES_ADMIN = { pending: 'Pendiente de pago', scheduled: 'Pedido programado' };
const TONOS = { placed: 'nueva', confirmed: 'nueva', preparing: 'activa', ready: 'lista', delivering: 'activa' };

const bajarPdf = (url, id) => {
  const link = document.createElement('a');
  link.href = url;
  link.download = `comprobante-${id.slice(0, 8).toUpperCase()}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
};

function DetallePedido() {
  const { id } = useParams();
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

  const handleCancelOrder = async () => {
    if (await preguntar('¿Cancelar este pedido?', { texto: 'No tiene costo mientras el restaurante no lo haya aceptado.', confirmar: 'Sí, cancelar', cancelar: 'No, seguir con él', peligro: true })) {
      runAction(() => orderService.cancelOrder(id), 'No se pudo cancelar el pedido');
    }
  };

  const handleConfirmDelivery = async () => {
    if (await preguntar('¿Recibiste tu pedido?', { confirmar: 'Sí, lo recibí', cancelar: 'Todavía no' })) {
      runAction(() => orderService.confirmDelivery(id), 'No se pudo confirmar la entrega');
    }
  };

  const handleConfirmPayment = async () => {
    if (await preguntar('¿Confirmar el pago?', { texto: order.approval_warning || `¿Confirmas que recibiste ${dinero(order.total)} por este pedido?`, confirmar: 'Sí, lo recibí', cancelar: 'Volver' })) {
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
        bajarPdf(url, id);
      } else {
        setReceiptUrl(url);
      }
      setReceiptSeen(true);
    } catch (err) {
      console.error('Error al abrir el comprobante:', err?.message);
      setActionError('No se pudo abrir el comprobante');
    }
  };

  // El mismo PDF que va en el correo
  const handleDownloadSummary = async () => {
    setActionError('');
    setWorking(true);
    try {
      bajarPdf(URL.createObjectURL(await orderService.getSummaryPdf(id)), id);
    } catch (err) {
      console.error('Error al descargar el comprobante:', err?.message);
      setActionError('No se pudo descargar el comprobante. Inténtalo de nuevo');
    } finally {
      setWorking(false);
    }
  };

  if (loading) return <Cargando texto="Cargando el pedido..." />;

  if (!order) {
    return (
      <Vacio icono="comanda" titulo={error || 'Pedido no encontrado'} texto="No pudimos abrir este pedido.">
        <Link to="/orders" className="btn btn-primary">Ver mis pedidos</Link>
      </Vacio>
    );
  }

  const retiro = esRetiro(order);
  const isOwner = !isAdmin || order.user_id === user.id; // a los demás el servidor solo les da los suyos
  const awaitingPayment = order.status === 'pending' && !['completed', 'refunded'].includes(order.payment_status) && !(order.scheduled_for && new Date(order.scheduled_for) < new Date());
  const enRevision = order.status === 'pending' && order.has_receipt;
  const titular = isOwner ? (enRevision ? 'Revisando tu pago' : TITULARES[order.status])
    : (enRevision ? 'Pago por confirmar' : TITULARES_ADMIN[order.status] ?? TITULARES[order.status]);
  const discount = parseFloat(order.discount_amount || 0);
  const llegada = !order.scheduled_for && ['preparing', 'ready', 'delivering'].includes(order.status) && order.estimated_delivery
    && diaYHora(retiro ? order.estimated_ready_at : order.estimated_delivery);

  return (
    <div className="pedido contenedor">
      <Link to={isAdmin && !isOwner ? '/admin/orders' : '/orders'} className="volver"><Icono nombre="atras" /> {isAdmin && !isOwner ? 'Gestión de pedidos' : 'Mis pedidos'}</Link>

      <header className="pedido-cabeza">
        <h1>{titular}</h1>
        {llegada && <p>{retiro ? 'Estará listo' : 'Llega'} aproximadamente <strong>{llegada}</strong></p>}
        {order.scheduled_for && !['delivered', 'cancelled'].includes(order.status) && <p>Para <strong>{diaYHora(order.scheduled_for)}</strong></p>}
        {order.status === 'delivered' && order.delivered_at && <p>{fechaYHora(order.delivered_at)}</p>}
        {order.status === 'cancelled' && (order.cancel_reason || order.cancelled_by) && (
          <p>Lo canceló {QUIEN_CANCELO[order.cancelled_by] ?? 'el sistema'}{order.cancel_reason ? <>: <strong>{order.cancel_reason}</strong></> : '.'} {['refunded', 'refund_pending'].includes(order.payment_status) && `${isOwner ? 'Tu' : 'El'} dinero se devuelve completo.`}</p>
        )}
      </header>

      {(actionError || notice || error) && <Mensaje tipo="error">{actionError || notice || error}</Mensaje>}

      <div className="pedido-columnas">
        <div className="pedido-comanda">
          <Comanda order={order} nivel="h2" tono={TONOS[order.status]} sub={fechaYHora(order.created_at)}
            lado={order.restaurant_name && <Link className="pedido-local" to={`/restaurants/${order.restaurant_id}`}>{order.restaurant_name}</Link>}
            talon={isOwner && tienePin(order) && <PinDeEntrega order={order} ocupado={working} onRenovar={() => runAction(() => orderService.renewPin(id), 'No se pudo generar otro PIN')} />}>
            {order.items?.length > 0 ? <Platos items={order.items} precios /> : <p className="form-hint">No hay productos en este pedido</p>}
            {order.special_instructions && <Nota>{order.special_instructions}</Nota>}
            <dl className="filas">
              <div><dt>Subtotal</dt><dd>{dinero(order.subtotal)}</dd></div>
              {discount > 0 && <div><dt>Descuento</dt><dd>{dinero(-discount)}</dd></div>}
              <div><dt>IVA</dt><dd>{dinero(order.tax)}</dd></div>
              {!retiro && <div><dt>Envío</dt><dd>{dinero(order.delivery_fee)}</dd></div>}
              {Number(order.tip_amount) > 0 && <div><dt>Propina</dt><dd>{dinero(order.tip_amount)}</dd></div>}
              <div className="total"><dt>Total</dt><dd>{dinero(order.total)}</dd></div>
            </dl>
            {Number(order.tip_after_amount) > 0 && <p className="form-hint">Después de la entrega dejaste {dinero(order.tip_after_amount)} de propina, con tarjeta.</p>}
          </Comanda>
          {order.status === 'delivered' && <button type="button" onClick={handleDownloadSummary} disabled={working} className="btn btn-outline btn-block pedido-pdf"><Icono nombre="descargar" /> Descargar comprobante</button>}
        </div>

        <div className="pedido-lado">
          {/* Pagar el pedido: el reintento usa este mismo pedido */}
          {isOwner && awaitingPayment && order.payment_method === 'card' && (
            <section className="caja">
              <h2>Completa el pago</h2>
              <PagoTarjeta
                amount={parseFloat(order.total)}
                onPay={(card) => {
                  setNotice('');
                  return paymentService.processPayment({ order_id: order.id, payment_method: 'card', ...card });
                }}
                onDone={loadOrder}
              />
            </section>
          )}
          {isOwner && awaitingPayment && order.payment_method === 'transfer' && (
            <FormularioTransferencia amount={parseFloat(order.total)} orderId={order.id} hasReceipt={order.has_receipt} onUploaded={loadOrder} />
          )}

          <ResenaPedido order={order} puedeCalificar={isOwner} onGuardada={loadOrder} />
          {isOwner && <PropinaPosterior order={order} onPagada={loadOrder} />}
          <ReclamoPedido order={order} puedeReclamar={isOwner} onCambio={loadOrder} />
          {isAdmin && <RevisionAdministrador order={order} ocupado={working} onDevolver={(result) => runAction(() => adminService.refundOrder(id, result), 'No se pudo guardar')} />}

          {isOwner && esAnterior(order) && order.status === 'delivering' && (
            <section className="caja">
              <h2>¿Ya lo tienes?</h2>
              <button onClick={handleConfirmDelivery} disabled={working} className="btn btn-primary btn-block">Confirmar entrega</button>
            </section>
          )}

          <section className="caja">
            {(order.status === 'delivering' || (order.status === 'ready' && order.delivery_person_id)) && (
              <div className="pedido-dato">
                <Icono nombre="moto" />
                <div>
                  <h2>{order.status === 'ready' ? 'Repartidor asignado' : isOwner ? 'Tu repartidor' : 'Repartidor'}</h2>
                  <p>{order.delivery_person_name || (order.status === 'ready' ? 'Asignado' : 'En camino')}</p>
                  {order.status === 'delivering' && order.delivery_person_phone && <p><a href={`tel:${order.delivery_person_phone}`}>{order.delivery_person_phone}</a></p>}
                </div>
              </div>
            )}
            <div className="pedido-dato">
              <Icono nombre={retiro ? 'tienda' : 'ubicacion'} />
              <div>
                <h2>{retiro ? 'Retiro en el local' : 'Dirección de entrega'}</h2>
                {retiro ? (
                  <p>{order.restaurant_name}{order.restaurant_address ? `, ${order.restaurant_address}` : ''}</p>
                ) : order.street && order.city ? (
                  <>
                    <p>{order.street}, {order.city}{order.postal_code && `, ${order.postal_code}`}</p>
                    {order.reference && <p className="form-hint">{order.reference}</p>}
                  </>
                ) : <p className="form-hint">Dirección no especificada</p>}
                {order.delivery_option && <p>Entrega: {ENTREGA[order.delivery_option].nombre.toLowerCase()}</p>}
                {order.delivery_instructions && <p>Para el repartidor: {order.delivery_instructions}</p>}
              </div>
            </div>
            <div className="pedido-dato">
              <Icono nombre={paymentMethod(order).icono} />
              <div>
                <h2>Pago</h2>
                <p>{paymentMethod(order).text}{paymentStatusText(order) && `: ${paymentStatusText(order).toLowerCase()}`}</p>
                {order.has_receipt && <button type="button" onClick={handleViewReceipt} className="btn btn-outline btn-sm"><Icono nombre="adjunto" /> Ver comprobante</button>}
                {receiptUrl && <img src={receiptUrl} alt="Comprobante de pago" className="private-photo" />}
                {isAdmin && awaitingPayment && order.payment_method === 'transfer' && (
                  order.has_receipt ? (
                    <>
                      <button onClick={handleConfirmPayment} disabled={working || !receiptSeen} className="btn btn-primary btn-block">Confirmar pago recibido</button>
                      {order.approval_warning && <p className="form-hint">{order.approval_warning}</p>}
                      {!receiptSeen && <p className="form-hint">Abre el comprobante antes de confirmar</p>}
                    </>
                  ) : <p className="form-hint">El cliente todavía no ha subido el comprobante</p>
                )}
              </div>
            </div>
            {isAdmin && order.user_name && (
              <div className="pedido-dato">
                <Icono nombre="persona" />
                <div>
                  <h2>Cliente</h2>
                  <p>{order.user_name}</p>
                  <p>{order.user_email}</p>
                  <p className="form-hint">ID: {order.user_id}</p>
                </div>
              </div>
            )}
          </section>

          <section className="caja">
            <h2>Lo que ha pasado</h2>
            <LineaDeTiempo order={order} propio={isOwner} />
          </section>

          {isOwner && <PedirDeNuevo order={order} className={`btn btn-block ${order.status === 'delivered' && !order.review ? 'btn-secondary' : 'btn-primary'}`} />}
          {isOwner && sePuedeCancelar(order) && <button onClick={handleCancelOrder} disabled={working} className="btn btn-danger-suave btn-block">Cancelar pedido</button>}
        </div>
      </div>
    </div>
  );
}

export default DetallePedido;
