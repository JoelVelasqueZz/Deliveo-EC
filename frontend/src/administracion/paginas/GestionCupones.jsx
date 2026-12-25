import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import EditorCupones from '../../compartido/componentes/EditorCupones';
import { cuponesDeAdministrador } from '../../compartido/api/editor-cupones';
import { restaurantService } from '../api/restaurantes';

function GestionCupones() {
  const [restaurantes, setRestaurantes] = useState([]);
  useEffect(() => {
    restaurantService.getAll().then((datos) => setRestaurantes(datos.restaurants)).catch((error) => console.error('Error al cargar restaurantes:', error?.message));
  }, []);

  return (
    <div className="panel-page">
      <div className="container container-6xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">🎟️ Cupones</h1>
            <p className="text-lg text-muted">Los de la plataforma y los de cada restaurante</p>
          </div>
          <Link to="/admin/dashboard" className="btn btn-secondary">← Volver al Dashboard</Link>
        </div>
        <EditorCupones cupones={cuponesDeAdministrador} restaurantes={restaurantes} />
      </div>
    </div>
  );
}

export default GestionCupones;
