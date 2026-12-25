import { dinero } from '../../compartido/utilidades/formato';

/** Lo que hay que saber antes de pagar: precios que cambiaron, algo agotado o un restaurante que ahora no recibe pedidos. */
function AvisoCotizacion({ cotizacion: { quote, error, unavailable, cambios }, cartItems, onQuitar }) {
  const agotados = cartItems.filter((item) => unavailable.includes(item.id));
  return (
    <>
      {error && (
        <div className="alert alert-error" role="alert">
          <span>⚠️</span>
          <div>
            <p>{error}</p>
            {agotados.map((item) => (
              <p key={item.cartItemId}><strong>{item.name}</strong> <button type="button" className="link-button" onClick={() => onQuitar(item.cartItemId)}>Quitar del carrito</button></p>
            ))}
          </div>
        </div>
      )}
      {cambios.length > 0 && (
        <div className="alert alert-warning" role="status">
          <span>💲</span>
          <div>
            <p><strong>Cambió el precio de algo que tenías en el carrito:</strong></p>
            {cambios.map((c) => <p key={c.cartItemId}>{c.name}: de {dinero(c.antes)} a {dinero(c.ahora)}</p>)}
          </div>
        </div>
      )}
      {quote && !quote.can_order && <div className="alert alert-warning" role="status"><span>⏰</span><p>{quote.reason}</p></div>}
    </>
  );
}

export default AvisoCotizacion;
