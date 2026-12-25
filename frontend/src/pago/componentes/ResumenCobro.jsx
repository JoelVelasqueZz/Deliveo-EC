import { dinero } from '../../compartido/utilidades/formato';

/** El desglose de una cotización, tal como se cobrará. */
function ResumenCobro({ quote, loading, retiro }) {
  if (!quote) return <p className="form-hint">{loading ? 'Calculando el total...' : ''}</p>;
  const fila = (etiqueta, valor) => <div><dt>{etiqueta}</dt><dd>{valor}</dd></div>;
  return (
    <dl className={`filas ${loading ? 'cobro-viejo' : ''}`} aria-busy={loading}>
      {fila('Subtotal', dinero(quote.subtotal))}
      {quote.discount > 0 && fila(`Descuento (${quote.coupon.code})`, `−${dinero(quote.discount)}`)}
      {fila(`IVA (${+(quote.tax_rate * 100).toFixed(2)} %)`, dinero(quote.tax))}
      {fila('Envío', retiro ? 'Retiras en el local' : quote.coupon?.free_shipping ? 'Gratis' : dinero(quote.delivery_fee))}
      {quote.tip > 0 && fila('Propina', dinero(quote.tip))}
      <div className="total"><dt>Total a pagar</dt><dd>{dinero(quote.total)}</dd></div>
    </dl>
  );
}

export default ResumenCobro;
