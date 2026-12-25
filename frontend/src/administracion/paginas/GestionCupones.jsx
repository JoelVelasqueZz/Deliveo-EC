import { useState, useEffect } from 'react';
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
      <header className="panel-cabeza">
        <div>
          <h1>Cupones</h1>
          <p>Los de la plataforma y los de cada restaurante</p>
        </div>
      </header>
      <EditorCupones cupones={cuponesDeAdministrador} restaurantes={restaurantes} />
    </div>
  );
}

export default GestionCupones;
