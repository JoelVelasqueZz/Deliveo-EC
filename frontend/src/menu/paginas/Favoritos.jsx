import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import favoriteService from '../api/favoritos';
import FotoPlato from '../../compartido/componentes/FotoPlato';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import { avisar } from '../../compartido/utilidades/avisos';
import { dinero } from '../../compartido/utilidades/formato';
import { volarAlCarrito } from '../../compartido/utilidades/volar';
import { useCart } from '../../compartido/contexto/ContextoCarrito';
import './Favoritos.css';

const Favoritos = () => {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addedId, setAddedId] = useState(null);
  const { addToCart, canOrder } = useCart();

  useEffect(() => {
    loadFavorites();
  }, []);

  const loadFavorites = async () => {
    try {
      setLoading(true);
      const data = await favoriteService.getFavorites();
      setFavorites(data.favorites || []);
    } catch (error) {
      console.error('Error cargando favoritos:', error?.message);
      setError('No se pudieron cargar tus favoritos');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFavorite = async (productId) => {
    try {
      await favoriteService.removeFavorite(productId);
      setFavorites(prev => prev.filter(fav => fav.id !== productId));
    } catch (error) {
      console.error('Error eliminando favorito:', error);
      avisar('No se pudo quitar de favoritos. Inténtalo de nuevo.');
    }
  };

  const handleAddToCart = async (product, foto) => {
    const agregado = await addToCart({
      id: product.id,
      name: product.name,
      price: parseFloat(product.price), 
      image_url: product.image_url,
      restaurant_id: product.restaurant_id,
      restaurant_name: product.restaurant_name
    }, 1);
    if (!agregado) return;
    volarAlCarrito(foto);
    setAddedId(product.id);
    setTimeout(() => setAddedId(null), 2000);
  };

  if (loading) return <Cargando texto="Cargando favoritos..." />;

  return (
    <div className="pagina contenedor">
      <header className="pagina-cabeza">
        <div>
          <h1>Mis favoritos</h1>
          {favorites.length > 0 && <p>{favorites.length} {favorites.length === 1 ? 'plato guardado' : 'platos guardados'}</p>}
        </div>
      </header>

      {error ? <Mensaje tipo="error">{error}</Mensaje> : favorites.length === 0 ? (
        <Vacio icono="corazon" titulo="Todavía no tienes favoritos" texto="Toca el corazón de un plato para encontrarlo aquí la próxima vez.">
          <Link to="/menu" className="btn btn-primary">Ver restaurantes</Link>
        </Vacio>
      ) : (
        <ul className="favoritos">
          {favorites.map((product) => (
            <li key={product.id} className={product.is_available ? '' : 'favorito-agotado'}>
              <div className="favorito-foto">
                <FotoPlato src={product.image_url} nombre={product.name} alt="" />
                <button type="button" className="btn-icon" onClick={() => handleRemoveFavorite(product.id)} aria-label={`Quitar de favoritos: ${product.name}`}><Icono nombre="corazon-lleno" /></button>
              </div>
              <h2><Link to={`/product/${product.id}`}>{product.name}</Link></h2>
              <p className="favorito-local">{product.restaurant_name}</p>
              <p className="favorito-texto">{product.description}</p>
              <div className="favorito-pie">
                <strong>{dinero(product.price)}</strong>
                <button type="button" className={`btn btn-sm ${addedId === product.id ? 'btn-success' : 'btn-outline'}`} onClick={(e) => handleAddToCart(product, e.currentTarget.closest('li').querySelector('.foto'))} disabled={!product.is_available || !canOrder}>
                  {!product.is_available ? 'No disponible' : <><Icono nombre={addedId === product.id ? 'listo' : 'mas'} /> {addedId === product.id ? 'Agregado' : 'Agregar'}</>}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Favoritos;
