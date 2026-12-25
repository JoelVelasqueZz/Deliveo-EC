import EditorMenu from '../../compartido/componentes/EditorMenu';
import { menuPropio } from '../../compartido/api/editor-menu';

const menu = menuPropio();

function MenuRestaurante() {
  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Mi menú</h1>
          <p>Categorías, productos, precios, extras y lo que está agotado</p>
        </div>
      </header>
      <EditorMenu menu={menu} />
    </div>
  );
}

export default MenuRestaurante;
