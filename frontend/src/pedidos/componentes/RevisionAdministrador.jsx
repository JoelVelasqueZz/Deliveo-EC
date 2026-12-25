import { esAnterior, esRetiro } from '../utilidades/estado-pedido';
import { dinero } from '../../compartido/utilidades/formato';

const PAGA = { platform: 'lo paga la plataforma', restaurant: 'lo paga el restaurante' };

/** Lo que solo ve el administrador: cómo se reparte el dinero y las transferencias por devolver. */
function RevisionAdministrador({ order, ocupado, onDevolver }) {
  const devolver = { refund_pending: true, refund_review: true }[order.payment_status];
  const fila = (nombre, valor, detalle) => (
    <div className="summary-row"><span className="summary-label">{nombre}{detalle && <small className="split-detail">{detalle}</small>}</span><span className="summary-value">{dinero(valor)}</span></div>
  );
  return (
    <>
      {devolver && (
        <div className="section-card card card-elevated">
          <h2 className="section-title">↩️ Transferencia por devolver</h2>
          <p className="form-hint">{order.payment_status === 'refund_review'
            ? 'El pedido se canceló antes de aprobar el pago, pero el cliente subió un comprobante. Revisa si el dinero llegó.'
            : 'El pago se aprobó y el pedido se canceló. Devuelve el dinero y márcalo aquí.'}</p>
          <div className="refund-actions">
            <button className="btn btn-success" disabled={ocupado} onClick={() => onDevolver('returned')}>✅ Ya devolví {dinero(order.total)}</button>
            {order.payment_status === 'refund_review' && <button className="btn btn-danger" disabled={ocupado} onClick={() => onDevolver('not_received')}>El dinero no llegó</button>}
          </div>
        </div>
      )}
      {!esAnterior(order) && (
        <div className="section-card card card-elevated">
          <h2 className="section-title">⚖️ Reparto del dinero</h2>
          {fila('Restaurante', order.restaurant_payout, 'Productos e IVA, menos la comisión')}
          {!esRetiro(order) && fila('Repartidor', Number(order.courier_fee) + Number(order.tip_amount) + Number(order.tip_after_amount), 'Envío y propinas')}
          {fila('Plataforma', order.platform_net, `Comisión de ${dinero(order.commission_amount)} (${+(order.commission_rate * 100).toFixed(2)} %)`)}
          {Number(order.discount_amount) > 0 && <p className="form-hint">El descuento de {dinero(order.discount_amount)} {PAGA[order.coupon_funded_by]}.</p>}
        </div>
      )}
    </>
  );
}

export default RevisionAdministrador;
