import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { menuService } from '../api/menu';
import FotoPlato from '../../compartido/componentes/FotoPlato';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import { volarAlCarrito } from '../../compartido/utilidades/volar';
import { dinero } from '../../compartido/utilidades/formato';
import { useCart, MAX_POR_PRODUCTO } from '../../compartido/contexto/ContextoCarrito';
import './DetalleProducto.css';

function DetalleProducto() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart, canOrder } = useCart();

  const [product, setProduct] = useState(null);
  const [selectedExtras, setSelectedExtras] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addedToCart, setAddedToCart] = useState(false);
  const foto = useRef(null);

  useEffect(() => {
    const loadProduct = async () => {
      try {
        setLoading(true);
        const data = await menuService.getProductById(id);
        setProduct(data.product);
      } catch (err) {
        setError(err.response?.status === 404 ? 'Este producto ya no está disponible' : 'Error al cargar el producto');
        console.error('Error al cargar el producto:', err?.message);
      } finally {
        setLoading(false);
      }
    };

    loadProduct();
  }, [id]);

  const handleExtraToggle = (extra) => {
    setSelectedExtras((prev) => {
      const exists = prev.find((e) => e.id === extra.id);
      if (exists) {
        return prev.filter((e) => e.id !== extra.id);
      } else {
        return [...prev, extra];
      }
    });
  };

  const calculateTotal = () => {
    if (!product) return 0;
    const basePrice = parseFloat(product.price);
    const extrasPrice = selectedExtras.reduce((sum, extra) => sum + parseFloat(extra.price), 0);
    return (basePrice + extrasPrice) * quantity;
  };

  const alRestaurante = `/restaurants/${product?.restaurant_id}`;
  const handleAddToCart = async () => {
    if (addedToCart) return;
    if (!await addToCart(product, quantity, selectedExtras)) return;
    setAddedToCart(true);
    volarAlCarrito(foto.current.firstChild);
    setTimeout(() => navigate(alRestaurante), 1500);
  };

  if (loading) return <Cargando texto="Cargando producto..." />;
  if (error || !product) {
    return (
      <Vacio icono="plato" titulo={error || 'Producto no encontrado'}>
        <Link to="/menu" className="btn btn-primary">Ver restaurantes</Link>
      </Vacio>
    );
  }

  return (
    <div className="producto contenedor">
      <Link to={alRestaurante} className="volver"><Icono nombre="atras" /> {product.restaurant_name}</Link>

      <div className="producto-columnas">
        <div className="producto-foto" ref={foto}><FotoPlato src={product.image_url} nombre={product.name} tipo={product.category_name} /></div>

        <div className="producto-datos">
          <h1>{product.name}</h1>
          <p className="producto-descripcion">{product.description}</p>
          <p className="producto-precio">{dinero(product.price)}</p>
          {(product.preparation_time || product.calories) && (
            <ul className="producto-extra">
              {product.preparation_time && <li><Icono nombre="reloj" /> {product.preparation_time} minutos de preparación</li>}
              {product.calories && <li><Icono nombre="llama" /> {product.calories} kcal</li>}
            </ul>
          )}

          {product.extras?.length > 0 && (
            <fieldset className="producto-extras">
              <legend>Extras</legend>
              {product.extras.map((extra) => {
                const elegido = selectedExtras.some((e) => e.id === extra.id);
                return (
                  <label key={extra.id} className="casilla">
                    <input type="checkbox" checked={elegido} onChange={() => handleExtraToggle(extra)} />
                    <span>{extra.name}</span>
                    <strong>+{dinero(extra.price)}</strong>
                  </label>
                );
              })}
            </fieldset>
          )}

          {product.sold_out && <Mensaje tipo="warning">Agotado por hoy</Mensaje>}
          <div className="producto-pedir">
            <div className="cantidad">
              <button type="button" className="btn-icon" onClick={() => setQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1} aria-label="Quitar uno"><Icono nombre="menos" /></button>
              <output aria-label="Cantidad">{quantity}</output>
              <button type="button" className="btn-icon" onClick={() => setQuantity(quantity + 1)} disabled={quantity >= MAX_POR_PRODUCTO} aria-label="Agregar uno"><Icono nombre="mas" /></button>
            </div>
            {canOrder ? (
              <button type="button" onClick={handleAddToCart} disabled={product.sold_out} aria-disabled={addedToCart} className={`btn btn-lg ${addedToCart ? 'btn-success' : 'btn-primary'}`}>
                {addedToCart ? <><Icono nombre="listo" /> Agregado al carrito</> : <>Agregar al carrito <span className="numeros">{dinero(calculateTotal())}</span></>}
              </button>
            ) : <p className="producto-total">Total <strong>{dinero(calculateTotal())}</strong></p>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default DetalleProducto;
