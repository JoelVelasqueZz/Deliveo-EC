import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { menuService } from '../api/menu';
import favoriteService from '../api/favoritos';
import { useCart } from '../../compartido/contexto/ContextoCarrito';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import Calificacion from '../../compartido/componentes/Calificacion';
import PortadaRestaurante from '../componentes/PortadaRestaurante';
import ResenasPublicas from '../componentes/ResenasPublicas';
import { dinero } from '../../compartido/utilidades/formato';
import { DIAS, estadoDe } from '../../compartido/utilidades/estado-restaurante';
import './PaginaRestaurante.css';
import './Restaurantes.css';

function Horario({ hours }) {
  const turnos = (d) => hours.filter((h) => h.day_of_week === d).map((h) => (h.opens === h.closes ? '24 horas' : `${h.opens} a ${h.closes}`)).join(' y ');
  return (
    <details className="restaurant-schedule">
      <summary>Ver horario</summary>
      <dl>{[1, 2, 3, 4, 5, 6, 0].map((d) => [<dt key={`d${d}`}>{DIAS[d]}</dt>, <dd key={`h${d}`}>{turnos(d) || 'Cerrado'}</dd>])}</dl>
    </details>
  );
}

function PaginaRestaurante() {
  const { id } = useParams();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [addedProduct, setAddedProduct] = useState(null);
  const [favorites, setFavorites] = useState({});
  const [loadingFavorite, setLoadingFavorite] = useState(null);

  const { addToCart, canOrder } = useCart();
  const { user } = useAuth();

  const cargar = useCallback(async () => {
    try {
      setDatos(await menuService.getRestaurant(id));
      setError('');
    } catch (err) {
      console.error('Error al cargar el restaurante:', err?.message);
      setError(err.response?.status === 404 ? 'Este restaurante ya no está disponible' : 'No pudimos cargar el menú. Inténtalo de nuevo en un momento.');
    }
  }, [id]);

  useEffect(() => {
    setDatos(null);
    setSelectedCategory(null);
    cargar();
    const cada = setInterval(cargar, 60000);
    return () => clearInterval(cada);
  }, [cargar]);

  useEffect(() => {
    if (!user) return;
    favoriteService.getFavorites()
      .then((data) => setFavorites(Object.fromEntries(data.favorites.map((f) => [f.id, true]))))
      .catch((err) => console.error('Error cargando favoritos:', err?.message));
  }, [user]);

  const handleAddToCart = async (product) => {
    const agregado = await addToCart({ ...product, restaurant_id: datos.restaurant.id, restaurant_name: datos.restaurant.name });
    if (!agregado) return;
    setAddedProduct(product.id);
    setTimeout(() => setAddedProduct(null), 2000);
  };

  const handleToggleFavorite = async (productId) => {
    setLoadingFavorite(productId);
    try {
      await favoriteService.toggleFavorite(productId, favorites[productId]);
      setFavorites((prev) => ({ ...prev, [productId]: !prev[productId] }));
    } catch (err) {
      console.error('Error al cambiar favorito:', err?.message);
      alert('Error al actualizar favorito');
    } finally {
      setLoadingFavorite(null);
    }
  };

  if (error || !datos) {
    return (
      <div className="menu-page">
        <div className="container container-7xl">
          {error ? (
            <div className="menu-empty">
              <div className="empty-icon">😕</div>
              <h3 className="heading-3">{error}</h3>
              <Link to="/menu" className="btn btn-primary mt-6">Ver restaurantes</Link>
            </div>
          ) : (
            <div className="menu-loading">
              <div className="loading-spinner loading-spinner-primary loading-spinner-xl"></div>
              <p className="text-lg text-muted mt-4">Cargando el menú...</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { restaurant: r, categories } = datos;
  const estado = estadoDe(r);

  return (
    <div className="menu-page">
      <div className="container container-7xl">
        <Link to="/menu" className="back-button btn btn-outline-secondary btn-sm">← Restaurantes</Link>

        <div className="restaurant-hero animate-fade-in-up">
          <PortadaRestaurante restaurante={r} />
          <div className="restaurant-hero-body">
            <div className="restaurant-title-row">
              <h1 className="heading-2">{r.name}</h1>
              <Calificacion promedio={r.rating} total={r.rating_count} />
            </div>
            <p className="restaurant-cuisine">{r.cuisine}</p>
            <p className="restaurant-description">{r.description}</p>
            <div className="restaurant-facts">
              <span><span className={`badge ${estado.clase}`}>{estado.texto}</span> {estado.detalle}</span>
              <span>⏱️ {r.prep_minutes} min{r.is_busy && ' (cocina ocupada)'}</span>
              <span>🛵 Envío {dinero(r.delivery_fee)}</span>
              {r.min_order > 0 && <span>🧾 Pedido mínimo {dinero(r.min_order)}</span>}
              {r.address && <span>📍 {[r.address, r.city].filter(Boolean).join(', ')}</span>}
            </div>
            <Horario hours={r.hours} />
          </div>
        </div>

        {!r.accepts_orders && (
          <div className="alert alert-warning animate-fade-in">
            <span>⏰</span>
            <p>{r.reason}. {r.hours.length > 0 && 'Puedes armar tu carrito y programar el pedido para más tarde.'}</p>
          </div>
        )}

        <div className="menu-categories animate-fade-in-up animate-delay-1">
          <button onClick={() => setSelectedCategory(null)} className={`category-chip ${selectedCategory === null ? 'active' : ''} hover-grow`}>Todos</button>
          {categories.map((category) => (
            <button key={category.id} onClick={() => setSelectedCategory(category.id)} className={`category-chip ${selectedCategory === category.id ? 'active' : ''} hover-grow`}>
              {category.name}
            </button>
          ))}
        </div>

        {categories.length === 0 && (
          <div className="menu-empty">
            <div className="empty-icon">🍽️</div>
            <h3 className="heading-3">Este restaurante todavía no tiene platos</h3>
          </div>
        )}

        {categories.filter((c) => !selectedCategory || c.id === selectedCategory).map((category) => (
          <section key={category.id} className="restaurant-category">
            <h2 className="heading-3">{category.name}</h2>
            <div className="products-grid grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {category.products.map((product, index) => (
                <div key={product.id} className={`product-card card-product animate-food-appear ${product.sold_out ? 'sold-out' : ''}`} style={{ animationDelay: `${index * 0.05}s` }}>
                  {user && (
                    <button
                      className={`favorite-btn ${favorites[product.id] ? 'active' : ''}`}
                      onClick={() => handleToggleFavorite(product.id)}
                      disabled={loadingFavorite === product.id}
                      title={favorites[product.id] ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                    >
                      {favorites[product.id] ? '❤️' : '🤍'}
                    </button>
                  )}

                  <Link to={`/product/${product.id}`} className="product-link">
                    <div className="product-image-container">
                      <img src={product.image_url || '/imagenes/productos/sin-imagen.svg'} alt={product.name} className="product-image" />
                      <div className="product-overlay">
                        <span className="view-detail-btn">Ver Detalles</span>
                      </div>
                    </div>
                  </Link>

                  <div className="product-content">
                    <h3 className="product-title">{product.name}</h3>
                    <p className="product-description">{product.description}</p>
                    <Calificacion promedio={product.rating} total={product.rating_count} vacio="" />

                    <div className="product-footer">
                      <span className="product-price">{dinero(product.price)}</span>
                      {product.sold_out ? (
                        <span className="badge badge-neutral">Agotado hoy</span>
                      ) : canOrder && (
                        <button onClick={() => handleAddToCart(product)} className={`btn btn-sm hover-lift ${addedProduct === product.id ? 'btn-success' : 'btn-primary'}`}>
                          {addedProduct === product.id ? '✓ Agregado' : '+ Agregar'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}

        <ResenasPublicas key={r.id} restaurante={r} />
      </div>
    </div>
  );
}

export default PaginaRestaurante;
