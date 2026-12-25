import EditorCupones from '../../compartido/componentes/EditorCupones';
import { cuponesPropios } from '../../compartido/api/editor-cupones';

function CuponesRestaurante() {
  return (
    <div className="panel-page">
      <div className="container container-6xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">🎟️ Mis cupones</h1>
            <p className="text-lg text-muted">Solo sirven en tu restaurante, y los pagas tú</p>
          </div>
        </div>
        <EditorCupones cupones={cuponesPropios} />
      </div>
    </div>
  );
}

export default CuponesRestaurante;
