import { useState, useEffect, useCallback } from 'react';
import Dialogo from './Dialogo';
import FotoPlato from './FotoPlato';
import Icono from './Icono';
import Mensaje from './Mensaje';
import Ventana from './Ventana';
import { avisar, preguntar } from '../utilidades/avisos';
import { dinero } from '../utilidades/formato';
import './EditorMenu.css';

/** Agotado por hoy vuelve solo en la siguiente apertura; sin fecha, cuando el restaurante lo active. */
function SelectorAgotado({ item, onCambiar }) {
  const estado = !item.is_available ? 'indefinite' : item.sold_out ? 'today' : 'available';
  return (
    <select className={`form-input agotado-${estado}`} value={estado} onChange={(e) => onCambiar(e.target.value)} aria-label={`Disponibilidad de ${item.name}`}>
      <option value="available">Disponible</option>
      <option value="today">Agotado hoy</option>
      <option value="indefinite">Agotado sin fecha</option>
    </select>
  );
}

/** Categorías, productos y extras. "menu" es menuDeAdministrador(id) o menuPropio(), de api/editor-menu.js, y no debe cambiar entre dibujos. */
function EditorMenu({ menu }) {
  // Estados generales
  const [activeTab, setActiveTab] = useState('products'); // 'categories' | 'products'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const mostrarExito = (texto) => { setError(''); avisar(texto, 'bien'); };
  const mostrarError = (texto) => setError(texto);

  // Estados de categorías
  const [categories, setCategories] = useState([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
    image_url: '',
    display_order: 0,
    is_active: true
  });

  // Estados de productos
  const [products, setProducts] = useState([]);
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    price: '',
    category_id: '',
    image_url: '',
    preparation_time: 15,
    calories: '',
    is_available: true
  });
  const [productFilters, setProductFilters] = useState({
    category_id: '',
    search: ''
  });

  // Estados de extras
  const [showExtrasModal, setShowExtrasModal] = useState(false);
  const [selectedProductForExtras, setSelectedProductForExtras] = useState(null);
  const [extras, setExtras] = useState([]);
  const [showExtraForm, setShowExtraForm] = useState(false);
  const [editingExtra, setEditingExtra] = useState(null);
  const [extraForm, setExtraForm] = useState({
    name: '',
    price: '',
    is_available: true
  });

  // ============================================
  // FUNCIONES DE CATEGORÍAS
  // ============================================
  const loadCategories = useCallback(async () => {
    try {
      setLoading(true);
      const data = await menu.getCategories();
      setCategories(data.categories || []);
    } catch (err) {
      console.error('Error al cargar categorías:', err);
      setError('Error al cargar categorías');
    } finally {
      setLoading(false);
    }
  }, [menu]);

  const handleCreateCategory = () => {
    setCategoryForm({
      name: '',
      description: '',
      image_url: '',
      display_order: 0,
      is_active: true
    });
    setEditingCategory(null);
    setError('');
    setShowCategoryModal(true);
  };

  const handleEditCategory = (category) => {
    setCategoryForm({
      name: category.name,
      description: category.description || '',
      image_url: category.image_url || '',
      display_order: category.display_order || 0,
      is_active: category.is_active
    });
    setEditingCategory(category);
    setError('');
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async () => {
    try {
      setLoading(true);
      setError('');

      if (editingCategory) {
        await menu.updateCategory(editingCategory.id, categoryForm);
        mostrarExito('Categoría actualizada');
      } else {
        await menu.createCategory(categoryForm);
        mostrarExito('Categoría creada');
      }

      setShowCategoryModal(false);
      loadCategories();
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al guardar categoría');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    if (!await preguntar('¿Eliminar esta categoría?', { confirmar: 'Eliminar', peligro: true })) {
      return;
    }

    try {
      setLoading(true);
      await menu.deleteCategory(id);
      mostrarExito('Categoría eliminada');
      loadCategories();
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al eliminar categoría');
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // FUNCIONES DE PRODUCTOS
  // ============================================
  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      const data = await menu.getProducts(productFilters);
      setProducts(data.products || []);
    } catch (err) {
      console.error('Error al cargar productos:', err);
      setError('Error al cargar productos');
    } finally {
      setLoading(false);
    }
  }, [menu, productFilters]);

  // Cargar datos iniciales, y los productos cada vez que cambian los filtros
  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleCreateProduct = () => {
    setProductForm({
      name: '',
      description: '',
      price: '',
      category_id: '',
      image_url: '',
      preparation_time: 15,
      calories: '',
      is_available: true
    });
    setEditingProduct(null);
    setError('');
    setShowProductModal(true);
  };

  const handleEditProduct = (product) => {
    setProductForm({
      name: product.name,
      description: product.description || '',
      price: product.price,
      category_id: product.category_id,
      image_url: product.image_url || '',
      preparation_time: product.preparation_time || 15,
      calories: product.calories || '',
      is_available: product.is_available
    });
    setEditingProduct(product);
    setError('');
    setShowProductModal(true);
  };

  const handleSaveProduct = async () => {
    try {
      setLoading(true);
      setError('');

      if (editingProduct) {
        await menu.updateProduct(editingProduct.id, productForm);
        mostrarExito('Producto actualizado');
      } else {
        await menu.createProduct(productForm);
        mostrarExito('Producto creado');
      }

      setShowProductModal(false);
      loadProducts();
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al guardar producto');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!await preguntar('¿Eliminar este producto?', { texto: 'También se eliminan sus extras.', confirmar: 'Eliminar', peligro: true })) {
      return;
    }

    try {
      setLoading(true);
      await menu.deleteProduct(id);
      mostrarExito('Producto eliminado');
      loadProducts();
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al eliminar producto');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAvailability = async (id) => {
    try {
      await menu.toggleProductAvailability(id);
      loadProducts();
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al cambiar disponibilidad');
    }
  };

  const handleStock = async (cambiar) => {
    try {
      await cambiar();
      mostrarExito('Disponibilidad actualizada');
      loadProducts();
      if (selectedProductForExtras) setExtras((await menu.getProductExtras(selectedProductForExtras.id)).extras || []);
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al cambiar disponibilidad');
    }
  };

  // ============================================
  // FUNCIONES DE EXTRAS
  // ============================================
  const handleManageExtras = async (product) => {
    setSelectedProductForExtras(product);
    setExtras([]);
    setError('');
    setShowExtrasModal(true);
    try {
      const data = await menu.getProductExtras(product.id);
      setExtras(data.extras || []);
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al cargar extras');
    }
  };

  const handleCreateExtra = () => {
    setExtraForm({
      name: '',
      price: '',
      is_available: true
    });
    setEditingExtra(null);
    setShowExtraForm(true);
  };

  const handleEditExtra = (extra) => {
    setExtraForm({
      name: extra.name,
      price: extra.price,
      is_available: extra.is_available
    });
    setEditingExtra(extra);
    setShowExtraForm(true);
  };

  const handleSaveExtra = async (e) => {
    e.preventDefault();
    try {
      setError('');

      if (editingExtra) {
        await menu.updateExtra(editingExtra.id, extraForm);
        mostrarExito('Extra actualizado');
      } else {
        await menu.createExtra(selectedProductForExtras.id, extraForm);
        mostrarExito('Extra creado');
      }

      setShowExtraForm(false);
      const data = await menu.getProductExtras(selectedProductForExtras.id);
      setExtras(data.extras || []);
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al guardar extra');
    }
  };

  const handleDeleteExtra = async (id) => {
    if (!await preguntar('¿Eliminar este extra?', { confirmar: 'Eliminar', peligro: true })) {
      return;
    }

    try {
      await menu.deleteExtra(id);
      mostrarExito('Extra eliminado');
      const data = await menu.getProductExtras(selectedProductForExtras.id);
      setExtras(data.extras || []);
    } catch (err) {
      mostrarError(err.response?.data?.error || 'Error al eliminar extra');
    }
  };

  const enVentana = showCategoryModal || showProductModal || showExtrasModal;
  const campo = (form, setForm, prefijo) => function Campo(nombre, etiqueta, opciones = {}, leer = (v) => v) {
    return (
      <div className="form-group">
        <label className="form-label" htmlFor={`${prefijo}-${nombre}`}>{etiqueta}</label>
        <input id={`${prefijo}-${nombre}`} className="form-input" value={form[nombre]} onChange={(e) => setForm({ ...form, [nombre]: leer(e.target.value) })} {...opciones} />
      </div>
    );
  };
  const casilla = (form, setForm, nombre, texto) => <label className="casilla"><input type="checkbox" checked={form[nombre]} onChange={(e) => setForm({ ...form, [nombre]: e.target.checked })} /> {texto}</label>;
  const foto = (form, setForm, prefijo, ejemplo) => (
    <div className="editor-foto">
      <FotoPlato src={form.image_url} nombre={form.name} alt="Vista previa" />
      {campo(form, setForm, prefijo)('image_url', 'Dirección de la foto', { placeholder: `${ejemplo} o https://...` })}
    </div>
  );
  const deCategoria = campo(categoryForm, setCategoryForm, 'c');
  const deProducto = campo(productForm, setProductForm, 'p');
  const deExtra = campo(extraForm, setExtraForm, 'x');
  const entero = (porDefecto) => (v) => parseInt(v) || porDefecto;

  return (
    <>
      {error && !enVentana && <Mensaje tipo="error">{error}</Mensaje>}

      <div className="pestanas">
        <button type="button" onClick={() => setActiveTab('products')} aria-pressed={activeTab === 'products'} className={activeTab === 'products' ? 'active' : ''}>Productos</button>
        <button type="button" onClick={() => setActiveTab('categories')} aria-pressed={activeTab === 'categories'} className={activeTab === 'categories' ? 'active' : ''}>Categorías</button>
      </div>

      {activeTab === 'categories' && (
        <>
          <div className="editor-barra"><button onClick={handleCreateCategory} className="btn btn-primary"><Icono nombre="mas" /> Nueva categoría</button></div>
          <div className="table-container">
            <table className="data-table apilable">
              <thead><tr><th>Nombre</th><th>Descripción</th><th className="numero">Orden</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id}>
                    <td className="todo"><strong>{category.name}</strong></td>
                    <td className="todo">{category.description || 'Sin descripción'}</td>
                    <td className="numero" data-l="Orden">{category.display_order}</td>
                    <td><span className={`badge ${category.is_active ? 'badge-success' : 'badge-error'}`}>{category.is_active ? 'Activa' : 'Inactiva'}</span></td>
                    <td className="acciones">
                      <button onClick={() => handleEditCategory(category)} className="btn-icon" title="Editar" aria-label={`Editar ${category.name}`}><Icono nombre="editar" /></button>
                      <button onClick={() => handleDeleteCategory(category.id)} className="btn-icon" title="Eliminar" aria-label={`Eliminar ${category.name}`}><Icono nombre="borrar" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {activeTab === 'products' && (
        <>
          <div className="editor-barra">
            <div className="campo-buscar">
              <Icono nombre="buscar" />
              <input type="search" className="form-input" aria-label="Buscar un producto" placeholder="Buscar un producto" value={productFilters.search} onChange={(e) => setProductFilters({ ...productFilters, search: e.target.value })} />
            </div>
            <select className="form-input" aria-label="Categoría" value={productFilters.category_id} onChange={(e) => setProductFilters({ ...productFilters, category_id: e.target.value })}>
              <option value="">Todas las categorías</option>
              {categories.filter((c) => c.is_active).map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
            </select>
            <button onClick={handleCreateProduct} className="btn btn-primary"><Icono nombre="mas" /> Nuevo producto</button>
          </div>

          <ul className="editor-lista">
            {products.map((product) => (
              <li key={product.id} className={!product.is_available || product.sold_out ? 'agotado' : ''}>
                <FotoPlato src={product.image_url} nombre={product.name} tipo={product.category_name} alt="" />
                <div className="editor-nombre">
                  <strong>{product.name}</strong>
                  <small>{product.category_name || 'Sin categoría'}, {product.preparation_time} min</small>
                </div>
                <span className="panel-monto">{dinero(product.price)}</span>
                <div className="editor-estado">
                  {menu.setProductStock
                    ? <SelectorAgotado item={product} onCambiar={(estado) => handleStock(() => menu.setProductStock(product.id, estado))} />
                    : <button onClick={() => handleToggleAvailability(product.id)} className="btn btn-outline btn-sm" aria-pressed={product.is_available} aria-label={`${product.name}: ${product.is_available ? 'disponible' : 'no disponible'}. Cambiar`}>{product.is_available ? 'Disponible' : 'No disponible'}</button>}
                </div>
                <div className="editor-acciones">
                  <button onClick={() => handleManageExtras(product)} className="btn btn-ghost btn-sm" aria-label={`Extras de ${product.name}`}>Extras</button>
                  <button onClick={() => handleEditProduct(product)} className="btn-icon" title="Editar" aria-label={`Editar ${product.name}`}><Icono nombre="editar" /></button>
                  <button onClick={() => handleDeleteProduct(product.id)} className="btn-icon" title="Eliminar" aria-label={`Eliminar ${product.name}`}><Icono nombre="borrar" /></button>
                </div>
              </li>
            ))}
          </ul>
          {products.length === 0 && <p className="panel-vacio">{loading ? 'Cargando productos...' : 'No hay productos que coincidan.'}</p>}
        </>
      )}

      {showCategoryModal && (
        <Dialogo titulo={editingCategory ? 'Editar categoría' : 'Nueva categoría'} confirmar="Guardar" ocupado={loading} error={error} onCerrar={() => setShowCategoryModal(false)} onEnviar={handleSaveCategory}>
          {deCategoria('name', 'Nombre', { required: true })}
          <div className="form-group">
            <label className="form-label" htmlFor="c-description">Descripción</label>
            <textarea id="c-description" value={categoryForm.description} onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })} className="form-input" rows="3" />
          </div>
          {foto(categoryForm, setCategoryForm, 'c', '/imagenes/categorias/pizzas.webp')}
          {deCategoria('display_order', 'Lugar en el menú', { type: 'number' }, entero(0))}
          {casilla(categoryForm, setCategoryForm, 'is_active', 'Visible en el menú')}
        </Dialogo>
      )}

      {showProductModal && (
        <Dialogo titulo={editingProduct ? 'Editar producto' : 'Nuevo producto'} confirmar="Guardar" ocupado={loading} error={error} onCerrar={() => setShowProductModal(false)} onEnviar={handleSaveProduct}>
          {deProducto('name', 'Nombre', { required: true })}
          <div className="form-group">
            <label className="form-label" htmlFor="p-description">Descripción</label>
            <textarea id="p-description" value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} className="form-input" rows="3" />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="p-category">Categoría</label>
              <select id="p-category" value={productForm.category_id} onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })} className="form-input" required>
                <option value="">Elige una</option>
                {categories.filter((c) => c.is_active).map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
              </select>
            </div>
            {deProducto('price', 'Precio ($)', { type: 'number', step: '0.01', required: true })}
          </div>
          {foto(productForm, setProductForm, 'p', '/imagenes/productos/hamburguesa-clasica.webp')}
          <div className="form-row">
            {deProducto('preparation_time', 'Minutos de preparación', { type: 'number' }, entero(15))}
            {deProducto('calories', <>Calorías <small>(opcional)</small></>, { type: 'number' })}
          </div>
          {casilla(productForm, setProductForm, 'is_available', 'Disponible para pedir')}
        </Dialogo>
      )}

      {showExtrasModal && selectedProductForExtras && (
        <Ventana titulo={`Extras de ${selectedProductForExtras.name}`} onCerrar={() => setShowExtrasModal(false)}>
          {error && <Mensaje tipo="error">{error}</Mensaje>}
          <div className="panel-lista">
            {extras.map((extra) => (
              <div key={extra.id} className="panel-row">
                <div><strong>{extra.name}</strong><small>+{dinero(extra.price)}</small></div>
                {menu.setExtraStock
                  ? <div className="editor-estado"><SelectorAgotado item={extra} onCambiar={(estado) => handleStock(() => menu.setExtraStock(extra.id, estado))} /></div>
                  : <span className={`badge ${extra.is_available ? 'badge-success' : 'badge-error'}`}>{extra.is_available ? 'Disponible' : 'No disponible'}</span>}
                <div className="editor-acciones">
                  <button onClick={() => handleEditExtra(extra)} className="btn-icon" title="Editar" aria-label={`Editar ${extra.name}`}><Icono nombre="editar" /></button>
                  <button onClick={() => handleDeleteExtra(extra.id)} className="btn-icon" title="Eliminar" aria-label={`Eliminar ${extra.name}`}><Icono nombre="borrar" /></button>
                </div>
              </div>
            ))}
          </div>
          {extras.length === 0 && !showExtraForm && <p className="panel-vacio">Todavía no tiene extras.</p>}
          {showExtraForm ? (
            <form onSubmit={handleSaveExtra} className="editor-extra">
              <h3>{editingExtra ? 'Editar extra' : 'Nuevo extra'}</h3>
              <div className="form-row">
                {deExtra('name', 'Nombre', { required: true })}
                {deExtra('price', 'Precio ($)', { type: 'number', step: '0.01', required: true })}
              </div>
              {casilla(extraForm, setExtraForm, 'is_available', 'Disponible')}
              <div className="panel-acciones">
                <button type="submit" className="btn btn-primary btn-sm">Guardar extra</button>
                <button type="button" onClick={() => setShowExtraForm(false)} className="btn btn-outline btn-sm">Cancelar</button>
              </div>
            </form>
          ) : <button onClick={handleCreateExtra} className="btn btn-outline btn-block"><Icono nombre="mas" /> Agregar un extra</button>}
        </Ventana>
      )}
    </>
  );
}

export default EditorMenu;
