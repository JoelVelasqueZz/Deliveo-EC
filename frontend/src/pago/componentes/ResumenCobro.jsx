import { dinero } from '../../compartido/utilidades/formato';

/** El desglose de una cotización, tal como se cobrará. */
function ResumenCobro({ quote, loading, retiro }) {
  const fila = (etiqueta, valor, clase = '') => (
    <div className={`summary-row ${clase}`}><span>{etiqueta}:</span><span className="font-semibold">{valor}</span></div>
  );
  if (!quote) return <p className="quote-waiting">{loading ? 'Calculando el total...' : ''}</p>;
  return (
    <div className={`quote-lines ${loading ? 'quote-stale' : ''}`} aria-busy={loading}>
      {fila('Subtotal', dinero(quote.subtotal))}
      {quote.discount > 0 && fila(`Descuento (${quote.coupon.code})`, `−${dinero(quote.discount)}`, 'discount-row')}
      {fila(`IVA (${+(quote.tax_rate * 100).toFixed(2)}%)`, dinero(quote.tax))}
      {fila('Envío', retiro ? 'Retiras en el local' : quote.coupon?.free_shipping ? 'Gratis' : dinero(quote.delivery_fee))}
      {quote.tip > 0 && fila('Propina', dinero(quote.tip))}
      <div className="summary-divider"></div>
      <div className="summary-total">
        <span className="total-label">Total a pagar:</span>
        <span className="total-value text-gradient">{dinero(quote.total)}</span>
      </div>
    </div>
  );
}

export default ResumenCobro;
