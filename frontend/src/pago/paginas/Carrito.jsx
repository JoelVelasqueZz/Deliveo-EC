import { Link } from 'react-router-dom';
import { useCart, MAX_POR_PRODUCTO } from '../../compartido/contexto/ContextoCarrito';
import { useCotizacion } from '../hooks/useCotizacion';
import ResumenCobro from '../componentes/ResumenCobro';
import AvisoCotizacion from '../componentes/AvisoCotizacion';
import FotoPlato from '../../compartido/componentes/FotoPlato';
import Icono from '../../compartido/componentes/Icono';
import { Vacio } from '../../compartido/componentes/Vacio';
import { dinero } from '../../compartido/utilidades/formato';
import './Carrito.css';

const totalDe = (item) => (parseFloat(item.price) + (item.extras?.reduce((sum, e) => sum + parseFloat(e.price), 0) || 0)) * item.quantity;

function Carrito() {
  const { cartItems, restaurant, updateQuantity, removeFromCart, clearCart } = useCart();
  const cotizacion = useCotizacion();
  const { quote, loading } = cotizacion;

  if (cartItems.length === 0) {
    return (
      <Vacio icono="bolsa" titulo="Tu carrito está vacío" texto="Elige un restaurante y agrega lo que se te antoje.">
        <Link to="/menu" className="btn btn-primary">Ver restaurantes</Link>
      </Vacio>
    );
  }

  return (
    <div className="pagina contenedor carrito">
      <header className="pagina-cabeza">
        <div>
          <h1>Tu carrito</h1>
          <p>{cartItems.length} {cartItems.length === 1 ? 'producto' : 'productos'} de <Link to={`/restaurants/${restaurant.id}`}>{restaurant.name}</Link></p>
        </div>
        <button type="button" onClick={clearCart} className="btn btn-ghost btn-sm"><Icono nombre="borrar" /> Vaciar carrito</button>
      </header>

      <AvisoCotizacion cotizacion={cotizacion} cartItems={cartItems} onQuitar={removeFromCart} />

      <div className="carrito-columnas">
        <ul className="carrito-platos">
          {cartItems.map((item) => (
            <li key={item.cartItemId}>
              <div className="carrito-foto"><FotoPlato src={item.image_url} nombre={item.name} alt="" /></div>
              <div className="carrito-texto">
                <h2>{item.name}</h2>
                {item.extras?.length > 0 && <p>con {item.extras.map((e) => `${e.name} (+${dinero(e.price)})`).join(', ')}</p>}
                <p>{dinero(item.price)} cada uno</p>
              </div>
              <div className="cantidad">
                <button type="button" className="btn-icon" onClick={() => updateQuantity(item.cartItemId, item.quantity - 1)} aria-label={`Quitar uno: ${item.name}`}><Icono nombre="menos" /></button>
                <output aria-label="Cantidad">{item.quantity}</output>
                <button type="button" className="btn-icon" onClick={() => updateQuantity(item.cartItemId, item.quantity + 1)} disabled={item.quantity >= MAX_POR_PRODUCTO} aria-label={`Agregar uno: ${item.name}`}><Icono nombre="mas" /></button>
              </div>
              <strong className="carrito-total">{dinero(totalDe(item))}</strong>
              <button type="button" className="btn-icon carrito-borrar" onClick={() => removeFromCart(item.cartItemId)} aria-label={`Eliminar ${item.name}`}><Icono nombre="borrar" /></button>
            </li>
          ))}
          <li><Link to={`/restaurants/${restaurant.id}`} className="volver"><Icono nombre="mas" /> Agregar algo más</Link></li>
        </ul>

        <aside className="cobro" aria-label="Resumen del pedido">
          <div className="comanda">
            <div className="comanda-papel">
              <h2>Resumen</h2>
              <ResumenCobro quote={quote} loading={loading} />
              <p className="form-hint">Con envío a domicilio. Al pagar puedes elegir retiro, programarlo, dejar propina o usar un cupón.</p>
              {quote ? <Link to="/checkout" className="btn btn-primary btn-lg btn-block">Ir a pagar</Link> : <button type="button" disabled className="btn btn-primary btn-lg btn-block">Ir a pagar</button>}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default Carrito;
