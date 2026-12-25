import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { menuService } from '../api/menu';
import favoriteService from '../api/favoritos';
import { useCart } from '../../compartido/contexto/ContextoCarrito';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import Calificacion from '../../compartido/componentes/Calificacion';
import FotoPlato from '../../compartido/componentes/FotoPlato';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import ResenasPublicas from '../componentes/ResenasPublicas';
import { avisar } from '../../compartido/utilidades/avisos';
import { volarAlCarrito } from '../../compartido/utilidades/volar';
import { dinero } from '../../compartido/utilidades/formato';
import { DIAS, estadoDe } from '../../compartido/utilidades/estado-restaurante';
import './PaginaRestaurante.css';

function Horario({ hours }) {
  const turnos = (d) => hours.filter((h) => h.day_of_week === d).map((h) => (h.opens === h.closes ? '24 horas' : `${h.opens} a ${h.closes}`)).join(' y ');
  return (
    <details className="local-horario">
      <summary>Ver horario</summary>
      <dl>{[1, 2, 3, 4, 5, 6, 0].map((d) => [<dt key={`d${d}`}>{DIAS[d]}</dt>, <dd key={`h${d}`}>{turnos(d) || 'Cerrado'}</dd>])}</dl>
    </details>
  );
}

/** Un plato de la carta: lo que se lee a la izquierda, la foto a la derecha. */
function Plato({ producto: p, categoria, agregado, favorito, ocupado, onAgregar, onFavorito }) {
  const foto = useRef(null);
  return (
    <li className={`plato ${p.sold_out ? 'plato-agotado' : ''}`}>
      <div className="plato-texto">
        <h3><Link to={`/product/${p.id}`}>{p.name}</Link></h3>
        <p>{p.description}</p>
        <div className="plato-precio"><strong>{dinero(p.price)}</strong> <Calificacion promedio={p.rating} total={p.rating_count} vacio="" /></div>
      </div>
      <div className="plato-foto" ref={foto}><FotoPlato src={p.image_url} nombre={p.name} tipo={categoria} alt="" /></div>
      <div className="plato-acciones">
        {p.sold_out ? <span className="badge">Agotado hoy</span> : onAgregar && (
          <button type="button" onClick={() => onAgregar(p, foto.current.firstChild)} className={`btn btn-sm ${agregado ? 'btn-success' : 'btn-outline'}`}>
            <Icono nombre={agregado ? 'listo' : 'mas'} /> {agregado ? 'Agregado' : 'Agregar'}
          </button>
        )}
        {onFavorito && (
          <button type="button" className={`btn-icon btn-sm plato-favorito ${favorito ? 'active' : ''}`} onClick={onFavorito} disabled={ocupado} aria-pressed={Boolean(favorito)} aria-label={`${favorito ? 'Quitar de favoritos' : 'Guardar en favoritos'}: ${p.name}`}>
            <Icono nombre={favorito ? 'corazon-lleno' : 'corazon'} />
          </button>
        )}
      </div>
    </li>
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

  const handleAddToCart = async (product, foto) => {
    const agregado = await addToCart({ ...product, restaurant_id: datos.restaurant.id, restaurant_name: datos.restaurant.name });
    if (!agregado) return;
    volarAlCarrito(foto);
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
      avisar('No se pudo cambiar el favorito. Inténtalo de nuevo.');
    } finally {
      setLoadingFavorite(null);
    }
  };

  if (error) {
    return (
      <Vacio icono="tienda" titulo={error}>
        <Link to="/menu" className="btn btn-primary">Ver restaurantes</Link>
      </Vacio>
    );
  }
  if (!datos) return <Cargando texto="Cargando el menú..." />;

  const { restaurant: r, categories } = datos;
  const estado = estadoDe(r);

  return (
    <div className="local-pagina contenedor">
      <Link to="/menu" className="volver"><Icono nombre="atras" /> Restaurantes</Link>

      <header className="portada-local">
        <div className="portada-texto">
          <h1>{r.name}</h1>
          <p className="portada-descripcion">{r.description}</p>
          <p className="portada-estado"><span className={`badge badge-lg ${estado.clase}`}>{estado.texto}</span> {estado.detalle}</p>
          <ul className="portada-datos">
            {r.cuisine && <li>{r.cuisine}</li>}
            <li><Calificacion promedio={r.rating} total={r.rating_count} /></li>
            <li><Icono nombre="reloj" /> {r.prep_minutes} min{r.is_busy && ' (cocina ocupada)'}</li>
            <li><Icono nombre="moto" /> Envío {dinero(r.delivery_fee)}</li>
            {r.min_order > 0 && <li><Icono nombre="bolsa" /> Mínimo {dinero(r.min_order)}</li>}
          </ul>
          {r.address && <p className="portada-direccion"><Icono nombre="ubicacion" /> {[r.address, r.city].filter(Boolean).join(', ')}</p>}
          <Horario hours={r.hours} />
        </div>
        <div className="portada-foto"><FotoPlato src={r.image_url} nombre={r.name} tipo={r.cuisine} /></div>
      </header>

      {!r.accepts_orders && <Mensaje tipo="warning">{`${r.reason}. ${r.hours.length > 0 ? 'Puedes armar tu carrito y programar el pedido para más tarde.' : ''}`}</Mensaje>}

      {categories.length === 0 ? <Vacio titulo="Este restaurante todavía no tiene platos" /> : (
        <nav className="pestanas carta-secciones" aria-label="Secciones del menú">
          <button type="button" onClick={() => setSelectedCategory(null)} className={selectedCategory === null ? 'active' : ''} aria-pressed={selectedCategory === null}>Todo el menú</button>
          {categories.map((category) => (
            <button type="button" key={category.id} onClick={() => setSelectedCategory(category.id)} className={selectedCategory === category.id ? 'active' : ''} aria-pressed={selectedCategory === category.id}>{category.name}</button>
          ))}
        </nav>
      )}

      {categories.filter((c) => !selectedCategory || c.id === selectedCategory).map((category) => (
        <section key={category.id} className="carta">
          <h2>{category.name}</h2>
          <ul className="carta-platos">
            {category.products.map((product) => (
              <Plato key={product.id} producto={product} categoria={category.name} agregado={addedProduct === product.id} favorito={favorites[product.id]}
                onAgregar={canOrder ? handleAddToCart : null} onFavorito={user ? () => handleToggleFavorite(product.id) : null} ocupado={loadingFavorite === product.id} />
            ))}
          </ul>
        </section>
      ))}

      <ResenasPublicas key={r.id} restaurante={r} />
    </div>
  );
}

export default PaginaRestaurante;
