import Mensaje from '../../compartido/componentes/Mensaje';
import { dinero } from '../../compartido/utilidades/formato';

/** Lo que hay que saber antes de pagar: precios que cambiaron, algo agotado o un restaurante que ahora no recibe pedidos. */
function AvisoCotizacion({ cotizacion: { quote, error, unavailable, cambios }, cartItems, onQuitar }) {
  const agotados = cartItems.filter((item) => unavailable.includes(item.id));
  return (
    <>
      {error && (
        <Mensaje tipo="error">
            <p>{error}</p>
            {agotados.map((item) => (
              <p key={item.cartItemId}><strong>{item.name}</strong> <button type="button" className="link-button" onClick={() => onQuitar(item.cartItemId)}>Quitar del carrito</button></p>
            ))}
        </Mensaje>
      )}
      {cambios.length > 0 && (
        <Mensaje tipo="warning" icono="info">
            <p><strong>Cambió el precio de algo que tenías en el carrito:</strong></p>
            {cambios.map((c) => <p key={c.cartItemId}>{c.name}: de {dinero(c.antes)} a {dinero(c.ahora)}</p>)}
        </Mensaje>
      )}
      {quote && !quote.can_order && <Mensaje tipo="warning">{quote.reason}</Mensaje>}
    </>
  );
}

export default AvisoCotizacion;
