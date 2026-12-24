import { useState, useEffect, useRef } from 'react';
import { menuService } from '../api/menu';
import TarjetaRestaurante from '../componentes/TarjetaRestaurante';
import './PaginaRestaurante.css';
import './Restaurantes.css';

function Restaurantes() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [soloAbiertos, setSoloAbiertos] = useState(false);
  const ultima = useRef(0);

  useEffect(() => {
    const cargar = async () => {
      const esta = ++ultima.current; // solo cuenta la última búsqueda
      try {
        const respuesta = await menuService.getRestaurants({ search: busqueda.trim() || undefined, cuisine: tipo || undefined, open: soloAbiertos || undefined });
        if (esta !== ultima.current) return;
        setDatos(respuesta);
        setError('');
      } catch (err) {
        if (esta !== ultima.current) return;
        console.error('Error al cargar restaurantes:', err?.message);
        setError('No pudimos cargar los restaurantes. Inténtalo de nuevo en un momento.');
      }
    };
    const espera = setTimeout(cargar, busqueda ? 300 : 0);
    const cada = setInterval(cargar, 60000); // abren, cierran y se ponen en pausa
    return () => { clearTimeout(espera); clearInterval(cada); };
  }, [busqueda, tipo, soloAbiertos]);

  const chip = (texto, activo, alPulsar) => (
    <button key={texto} type="button" onClick={alPulsar} className={`category-chip ${activo ? 'active' : ''} hover-grow`} aria-pressed={activo}>{texto}</button>
  );

  return (
    <div className="menu-page">
      <div className="container container-7xl">
        <div className="menu-header animate-fade-in-up">
          <h1 className="heading-1 text-gradient">🍽️ Restaurantes</h1>
          <p className="text-lg text-muted">Elige dónde quieres pedir hoy</p>
        </div>

        <div className="menu-search animate-fade-in-up animate-delay-1">
          <div className="search-box">
            <input type="search" placeholder="Busca un restaurante o un plato..." aria-label="Buscar restaurante o plato"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="input input-lg" />
          </div>
        </div>

        <div className="menu-categories animate-fade-in-up animate-delay-2">
          {chip('Todos', !tipo, () => setTipo(''))}
          {(datos?.cuisines ?? []).map((c) => chip(c, tipo === c, () => setTipo(tipo === c ? '' : c)))}
          {chip('🟢 Reciben pedidos ahora', soloAbiertos, () => setSoloAbiertos(!soloAbiertos))}
        </div>

        {error ? (
          <div className="alert alert-error animate-shake"><span>⚠️</span><p>{error}</p></div>
        ) : !datos ? (
          <div className="menu-loading">
            <div className="loading-spinner loading-spinner-primary loading-spinner-xl"></div>
            <p className="text-lg text-muted mt-4">Buscando restaurantes...</p>
          </div>
        ) : datos.restaurants.length === 0 ? (
          <div className="menu-empty">
            <div className="empty-icon">😕</div>
            <h3 className="heading-3">No encontramos restaurantes</h3>
            <p className="text-muted">Prueba con otra búsqueda o quita algún filtro</p>
          </div>
        ) : (
          <div className="restaurants-grid">
            {datos.restaurants.map((r, i) => <TarjetaRestaurante key={r.id} restaurante={r} retraso={`${i * 0.05}s`} />)}
          </div>
        )}
      </div>
    </div>
  );
}

export default Restaurantes;
