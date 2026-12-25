import EditorMenu from '../../compartido/componentes/EditorMenu';
import { menuPropio } from '../../compartido/api/editor-menu';
import './Restaurante.css';

const menu = menuPropio();

function MenuRestaurante() {
  return (
    <div className="menu-management">
      <div className="container container-7xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">🍽️ Mi menú</h1>
            <p className="text-lg text-muted">Categorías, productos, precios, extras y lo que está agotado</p>
          </div>
        </div>
        <EditorMenu menu={menu} />
      </div>
    </div>
  );
}

export default MenuRestaurante;
