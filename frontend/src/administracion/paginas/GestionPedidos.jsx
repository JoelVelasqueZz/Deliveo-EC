import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminService } from '../api/administracion';
import { restaurantService } from '../api/restaurantes';
import { paymentMethod, paymentStatusText } from '../../pedidos/utilidades/pago-pedido';
import { ESTADOS, estadoPedido, esAnterior, esRetiro } from '../../pedidos/utilidades/estado-pedido';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { dinero, diaYHora, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import Dialogo from '../../compartido/componentes/Dialogo';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';


// A dónde puede hacer avanzar un administrador cada pedido, como lo haría el restaurante. El servidor lo comprueba.
const SIGUIENTE = { placed: ['preparing'], preparing: ['ready'] };
const cambiosDe = (order) => {
  if (['delivered', 'cancelled'].includes(order.status)) return [];
  const avances = esAnterior(order) ? { confirmed: ['preparing', 'ready'], preparing: ['ready'] } : SIGUIENTE;
  return [...(avances[order.status] ?? []), 'cancelled'];
};

const SIN_FILTROS = { status: '', searchTerm: '', dateFrom: '', dateTo: '', restaurant: '', refunds: '' };

const POR_PAGINA = 50;

function GestionPedidos() {
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [parametros] = useSearchParams();
  const [filters, setFilters] = useState({ ...SIN_FILTROS, refunds: parametros.get('refunds') ? 'true' : '' });
  const [restaurants, setRestaurants] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [prepMinutes, setPrepMinutes] = useState('30');
  const [updating, setUpdating] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    restaurantService.getAll().then((data) => setRestaurants(data.restaurants)).catch((err) => console.error('Error al cargar restaurantes:', err?.message));
  }, []);

  const pedido = useRef(null); // ignora la respuesta de un filtro que ya se cambió
  const loadOrders = useCallback(async () => {
    const este = {};
    pedido.current = este;
    try {
      const data = await adminService.getAllOrders({
        limit: POR_PAGINA, offset: (pagina - 1) * POR_PAGINA,
        ...(filters.status && { status: filters.status }),
        ...(filters.searchTerm && { search: filters.searchTerm }),
        ...(filters.dateFrom && { dateFrom: filters.dateFrom }),
        ...(filters.dateTo && { dateTo: filters.dateTo }),
        ...(filters.restaurant && { restaurant_id: filters.restaurant }),
        ...(filters.refunds && { refunds: 'true' })
      });
      if (pedido.current !== este) return;
      setOrders(data.orders || []);
      setTotal(data.pagination.total);
      setPagina((p) => Math.min(p, Math.max(1, Math.ceil(data.pagination.total / POR_PAGINA)))); // la última pudo quedarse vacía
      setError('');
    } catch (err) {
      console.error('Error al cargar pedidos:', err?.message);
      if (pedido.current === este) setError('No se pudieron cargar los pedidos');
    } finally {
      if (pedido.current === este) setLoading(false);
    }
  }, [filters, pagina]);
  useEnVivo(loadOrders); // se actualiza sin quitar la lista de la pantalla

  const handleStatusChange = (order) => {
    setSelectedOrder(order);
    setNewStatus('');
    setStatusNotes('');
    setPrepMinutes('30');
    setModalError('');
    setShowStatusModal(true);
  };

  const handleUpdateStatus = async () => {
    if (!selectedOrder || !newStatus) return;

    try {
      setUpdating(true);
      setModalError('');

      await adminService.updateOrderStatus(selectedOrder.id, {
        status: newStatus, notes: statusNotes, ...(newStatus === 'preparing' && { prep_minutes: Number(prepMinutes) })
      });
      await loadOrders();

      setShowStatusModal(false);
      setSelectedOrder(null);
      setStatusNotes('');
    } catch (err) {
      console.error('Error al actualizar estado:', err?.message);
      setModalError(mensajeDe(err, 'Error al actualizar el estado del pedido'));
    } finally {
      setUpdating(false);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
    setPagina(1);
  };

  const clearFilters = () => {
    setFilters(SIN_FILTROS);
    setPagina(1);
  };

  const paginas = Math.ceil(total / POR_PAGINA);

  if (loading && orders.length === 0) return <Cargando texto="Cargando pedidos..." />;

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Pedidos</h1>
          <p>{total} {total === 1 ? 'pedido' : 'pedidos'} de todos los restaurantes, al día</p>
        </div>
      </header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}

      <div className="filtros">
        <div className="form-group">
          <label className="form-label" htmlFor="f-status">Estado</label>
          <select id="f-status" value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)} className="form-input">
            <option value="">Todos</option>
            {Object.entries(ESTADOS).map(([estado, { texto }]) => <option key={estado} value={estado}>{texto}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="f-restaurant">Restaurante</label>
          <select id="f-restaurant" value={filters.restaurant} onChange={(e) => handleFilterChange('restaurant', e.target.value)} className="form-input">
            <option value="">Todos</option>
            {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div className="form-group ancho">
          <label className="form-label" htmlFor="f-search">Buscar</label>
          <input id="f-search" type="search" value={filters.searchTerm} onChange={(e) => handleFilterChange('searchTerm', e.target.value)} placeholder="Nombre, correo o número" className="form-input" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="f-from">Desde</label>
          <input id="f-from" type="date" value={filters.dateFrom} onChange={(e) => handleFilterChange('dateFrom', e.target.value)} className="form-input" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="f-to">Hasta</label>
          <input id="f-to" type="date" value={filters.dateTo} onChange={(e) => handleFilterChange('dateTo', e.target.value)} className="form-input" />
        </div>
      </div>
      <div className="panel-titulo">
        <label className="casilla"><input type="checkbox" checked={Boolean(filters.refunds)} onChange={(e) => handleFilterChange('refunds', e.target.checked ? 'true' : '')} /> Solo transferencias por devolver</label>
        {Object.values(filters).some(Boolean) && <button onClick={clearFilters} className="btn btn-ghost btn-sm">Limpiar filtros</button>}
      </div>

      {orders.length === 0 ? <Vacio icono="comanda" titulo="No hay pedidos" texto="Ninguno coincide con los filtros." /> : (
        <div className="table-container">
          <table className="data-table apilable">
            <thead><tr><th>Pedido</th><th>Cliente</th><th>Entrega</th><th className="numero">Total</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>
              {orders.map((order) => {
                const estado = estadoPedido(order.status);
                const cambios = cambiosDe(order);
                const numero = `#${String(order.id).slice(0, 8).toUpperCase()}`;
                return (
                  <tr key={order.id}>
                    <td data-l="Pedido" className="cuando"><strong className="numeros">{numero}</strong><small>{order.restaurant_name || restaurants.find((r) => r.id === order.restaurant_id)?.name || 'Sin restaurante'}</small><small>{fechaYHora(order.created_at)}</small>{order.scheduled_for && <small>Para {diaYHora(order.scheduled_for)}</small>}</td>
                    <td data-l="Cliente" className="cliente">{order.user_name || 'Desconocido'}<small>{order.user_email}</small></td>
                    <td data-l="Entrega" className="direccion">{esRetiro(order) ? 'Retiro en el local' : order.street && order.city ? <>{order.street}<small>{order.city}</small></> : 'Sin dirección'}</td>
                    <td className="numero" data-l="Total"><strong>{dinero(order.total)}</strong><small>{paymentStatusText(order) || paymentMethod(order).text}</small><small>{order.item_count || 0} {Number(order.item_count) === 1 ? 'producto' : 'productos'}</small></td>
                    <td data-l="Estado"><span className={`badge ${estado.clase}`}>{estado.texto}</span></td>
                    <td className="acciones">
                      <Link to={`/orders/${order.id}`} className="btn-icon" title="Ver detalle" aria-label={`Ver el pedido ${numero}`}><Icono nombre="ojo" /></Link>
                      <button onClick={() => handleStatusChange(order)} className="btn-icon" title={cambios.length ? 'Cambiar estado' : 'Este pedido ya terminó'} aria-label={`Cambiar el estado de ${numero}`} disabled={cambios.length === 0}><Icono nombre="editar" /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {paginas > 1 && (
        <nav className="paginas" aria-label="Páginas">
          <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}><Icono nombre="atras" /> Más recientes</button>
          <span>Página {pagina} de {paginas}</span>
          <button className="btn btn-outline btn-sm" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Anteriores <Icono nombre="adelante" /></button>
        </nav>
      )}

      {showStatusModal && selectedOrder && (
        <Dialogo titulo={`Pedido #${String(selectedOrder.id).slice(0, 8).toUpperCase()}`} confirmar="Cambiar estado" peligro={newStatus === 'cancelled'} ocupado={updating} error={modalError}
          desactivado={!newStatus || (newStatus === 'cancelled' && !statusNotes.trim())} onCerrar={() => setShowStatusModal(false)} onEnviar={handleUpdateStatus}>
          <p className="form-hint">{selectedOrder.user_name}, {dinero(selectedOrder.total)}. Ahora está en «{estadoPedido(selectedOrder.status).texto}».</p>
          <div className="form-group">
            <label className="form-label" htmlFor="nuevo-estado">Nuevo estado</label>
            <select id="nuevo-estado" value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="form-input" disabled={updating}>
              <option value="" disabled>Elige un estado</option>
              {cambiosDe(selectedOrder).map((estado) => <option key={estado} value={estado}>{ESTADOS[estado].texto}</option>)}
            </select>
          </div>
          {newStatus === 'preparing' && (
            <div className="form-group">
              <label className="form-label" htmlFor="prep">Minutos de preparación</label>
              <input id="prep" type="number" min="1" max="180" className="form-input" value={prepMinutes} onChange={(e) => setPrepMinutes(e.target.value)} disabled={updating} />
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="notas">{newStatus === 'cancelled' ? 'Motivo, lo verá el cliente' : <>Notas <small>(opcional)</small></>}</label>
            <textarea id="notas" value={statusNotes} onChange={(e) => setStatusNotes(e.target.value)} placeholder={newStatus === 'cancelled' ? 'Por qué se cancela. Si ya pagó, se le devuelve todo' : ''} maxLength={300} className="form-input" rows="3" disabled={updating} />
          </div>
        </Dialogo>
      )}
    </div>
  );
}

export default GestionPedidos;
