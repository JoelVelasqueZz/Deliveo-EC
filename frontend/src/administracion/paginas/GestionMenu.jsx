import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import EditorMenu from '../../compartido/componentes/EditorMenu';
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
    <div className="menu-management">
      <div className="container container-7xl">
        <div className="admin-header animate-fade-in-up">
          <div>
            <h1 className="heading-1">🍽️ Gestión de Menú</h1>
            <p className="text-lg text-muted">Categorías, productos y extras de cada restaurante</p>
          </div>
          <Link to="/admin/dashboard" className="btn btn-secondary">← Volver al Dashboard</Link>
        </div>

        {error && <div className="alert alert-error"><span>⚠️</span><p>{error}</p></div>}

        <div className="filters-card card">
          <div className="filter-group">
            <label className="filter-label" htmlFor="restaurante">Restaurante</label>
            <select id="restaurante" className="filter-select" value={elegido ?? ''} onChange={(e) => setParametros({ restaurante: e.target.value }, { replace: true })}>
              {restaurantes.map((r) => <option key={r.id} value={r.id}>{r.name}{r.status === 'suspended' ? ' (suspendido)' : ''}</option>)}
            </select>
          </div>
        </div>

        {menu && <EditorMenu key={elegido} menu={menu} />}
      </div>
    </div>
  );
}

export default GestionMenu;
