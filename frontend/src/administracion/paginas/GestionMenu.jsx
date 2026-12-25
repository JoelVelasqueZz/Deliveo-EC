import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import EditorMenu from '../../compartido/componentes/EditorMenu';
import Mensaje from '../../compartido/componentes/Mensaje';
import { menuDeAdministrador } from '../../compartido/api/editor-menu';
import { restaurantService } from '../api/restaurantes';

function GestionMenu() {
  const [restaurantes, setRestaurantes] = useState([]);
  const [error, setError] = useState('');
  const [parametros, setParametros] = useSearchParams();
  const elegido = parametros.get('restaurante') || restaurantes[0]?.id;
  const menu = useMemo(() => (elegido ? menuDeAdministrador(elegido) : null), [elegido]);

  useEffect(() => {
    restaurantService.getAll()
      .then((data) => setRestaurantes(data.restaurants))
      .catch((err) => { console.error('Error al cargar restaurantes:', err?.message); setError('Error al cargar los restaurantes'); });
  }, []);

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Menús</h1>
          <p>Categorías, productos y extras de cada restaurante</p>
        </div>
        <div>
          <label className="visually-hidden" htmlFor="restaurante">Restaurante</label>
          <select id="restaurante" className="form-input" value={elegido ?? ''} onChange={(e) => setParametros({ restaurante: e.target.value }, { replace: true })}>
            {restaurantes.map((r) => <option key={r.id} value={r.id}>{r.name}{r.status === 'suspended' ? ' (suspendido)' : ''}</option>)}
          </select>
        </div>
      </header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {menu && <EditorMenu key={elegido} menu={menu} />}
    </div>
  );
}

export default GestionMenu;
