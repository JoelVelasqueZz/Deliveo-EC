import { useState, useEffect, useRef } from 'react';
import { menuService } from '../api/menu';
import TarjetaRestaurante from '../componentes/TarjetaRestaurante';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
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

  const ficha = (texto, activo, alPulsar) => (
    <button key={texto} type="button" onClick={alPulsar} className={`ficha ${activo ? 'active' : ''}`} aria-pressed={activo}>{texto}</button>
  );

  return (
    <div className="pagina contenedor">
      <header className="pagina-cabeza">
        <div>
          <h1>Restaurantes</h1>
          <p>Elige dónde quieres pedir hoy</p>
        </div>
        <div className="busqueda">
          <Icono nombre="buscar" />
          <input type="search" placeholder="Busca un restaurante o un plato" aria-label="Buscar restaurante o plato" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="form-input" />
        </div>
      </header>

      <div className="locales-filtros">
        <div className="fichas">
          {ficha('Todos', !tipo, () => setTipo(''))}
          {(datos?.cuisines ?? []).map((c) => ficha(c, tipo === c, () => setTipo(tipo === c ? '' : c)))}
        </div>
        <label className="casilla"><input type="checkbox" checked={soloAbiertos} onChange={(e) => setSoloAbiertos(e.target.checked)} /> Reciben pedidos ahora</label>
      </div>

      {error ? <Mensaje tipo="error">{error}</Mensaje> : !datos ? <Cargando texto="Buscando restaurantes..." /> : datos.restaurants.length === 0 ? (
        <Vacio icono="buscar" titulo="No encontramos restaurantes" texto="Prueba con otra búsqueda o quita algún filtro." />
      ) : (
        <div className="locales">{datos.restaurants.map((r) => <TarjetaRestaurante key={r.id} restaurante={r} />)}</div>
      )}
    </div>
  );
}

export default Restaurantes;
