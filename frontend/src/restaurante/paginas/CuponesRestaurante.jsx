import EditorCupones from '../../compartido/componentes/EditorCupones';
import { cuponesPropios } from '../../compartido/api/editor-cupones';

function CuponesRestaurante() {
  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Mis cupones</h1>
          <p>Solo sirven en tu restaurante, y los pagas tú</p>
        </div>
      </header>
      <EditorCupones cupones={cuponesPropios} />
    </div>
  );
}

export default CuponesRestaurante;
