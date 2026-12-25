import { useState, useEffect, useCallback, useRef } from 'react';
import { userService } from '../api/usuarios';
import Dialogo from '../../compartido/componentes/Dialogo';
import Icono from '../../compartido/componentes/Icono';
import ModalConfirmacion from '../../compartido/componentes/ModalConfirmacion';
import { Inicial } from '../../compartido/componentes/MenuCuenta';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import Ventana from '../../compartido/componentes/Ventana';
import { avisar, preguntar } from '../../compartido/utilidades/avisos';
import { NOMBRE_ROL } from '../../compartido/utilidades/inicio';
import { dinero, fechaCorta, fechaYHora } from '../../compartido/utilidades/formato';

const GestionUsuarios = () => {
  // Estados principales
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeCustomers: 0,
    totalAdmins: 0,
    newUsers: 0
  });
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0
  });

  // Filtros
  const [filters, setFilters] = useState({
    role: 'all',
    status: 'all',
    search: ''
  });

  // Modales
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userOrderStats, setUserOrderStats] = useState(null);

  // Formularios
  const [roleForm, setRoleForm] = useState({
    role: '',
    notes: ''
  });

  // ============================================
  // CARGAR DATOS
  // ============================================
  const loadStats = async () => {
    try {
      const data = await userService.getUserStats();
      setStats(data.stats);
    } catch (error) {
      console.error('Error al cargar estadísticas:', error);
    }
  };

  const { page, limit } = pagination;
  const lastRequest = useRef(0);
  const loadUsers = useCallback(async () => {
    const request = ++lastRequest.current; // solo cuenta la última búsqueda
    try {
      setLoading(true);
      const params = {
        role: filters.role,
        status: filters.status,
        search: filters.search,
        page,
        limit
      };
      const data = await userService.getAllUsers(params);
      if (request !== lastRequest.current) return;
      setUsers(data.users);
      setPagination(prev => ({
        ...prev,
        page: Math.min(prev.page, Math.max(1, data.pagination.totalPages)),
        total: data.pagination.total,
        totalPages: data.pagination.totalPages
      }));
    } catch (error) {
      console.error('Error al cargar usuarios:', error);
      avisar('No se pudieron cargar los usuarios');
    } finally {
      setLoading(false);
    }
  }, [filters, page, limit]);

  useEffect(() => {
    loadStats();
    loadUsers();
  }, [loadUsers]);

  // ============================================
  // MANEJO DE FILTROS
  // ============================================
  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, page: 1 })); // Reset a página 1
  };

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setFilters(prev => ({ ...prev, search: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  // ============================================
  // ACCIONES DE USUARIOS
  // ============================================
  const handleViewDetails = async (user) => {
    try {
      setSelectedUser(user);
      setUserOrderStats(null);
      setShowDetailsModal(true);

      // Cargar estadísticas de pedidos si es cliente
      if (user.role === 'customer') {
        const data = await userService.getUserOrderStats(user.id);
        setUserOrderStats(data.stats);
      }
    } catch (error) {
      console.error('Error al cargar detalles:', error);
    }
  };

  const handleOpenRoleModal = (user) => {
    setSelectedUser(user);
    setRoleForm({
      role: user.role,
      notes: ''
    });
    setShowRoleModal(true);
  };

  const handleChangeRole = async () => {
    try {
      if (!roleForm.role) {
        avisar('Elige un rol');
        return;
      }

      await userService.changeUserRole(selectedUser.id, roleForm);
      avisar('Rol cambiado', 'bien');
      setShowRoleModal(false);
      loadStats();
      loadUsers();
    } catch (error) {
      console.error('Error al cambiar rol:', error);
      avisar(error.response?.data?.error || 'Error al cambiar rol');
    }
  };

  const handleToggleStatus = async (user) => {
    try {
      const newStatus = !user.is_active;
      const confirmMessage = newStatus
        ? `¿Activar la cuenta de ${user.name}?`
        : `¿Desactivar la cuenta de ${user.name}?`;

      if (!await preguntar(confirmMessage, { confirmar: newStatus ? 'Activar' : 'Desactivar', peligro: !newStatus })) return;

      await userService.toggleUserStatus(user.id, { is_active: newStatus });
      avisar(newStatus ? 'Cuenta activada' : 'Cuenta desactivada', 'bien');
      loadStats();
      loadUsers();
    } catch (error) {
      console.error('Error al cambiar estado:', error);
      avisar(error.response?.data?.error || 'Error al cambiar estado');
    }
  };

  const handleOpenDeleteModal = (user) => {
    setSelectedUser(user);
    setShowDeleteModal(true);
  };

  const handleDeleteUser = async () => {
    try {
      await userService.deleteUser(selectedUser.id);
      avisar('Usuario eliminado', 'bien');
      setShowDeleteModal(false);
      loadStats();
      loadUsers();
    } catch (error) {
      console.error('Error al eliminar usuario:', error);
      avisar(error.response?.data?.error || 'Error al eliminar usuario');
    }
  };

  // ============================================
  // UTILIDADES
  // ============================================
  const getStatusBadge = (isActive) => <span className={`badge ${isActive ? 'badge-success' : 'badge-warning'}`}>{isActive ? 'Activa' : 'Inactiva'}</span>;

  // has_password puede ser null: cuenta antigua de Google de la que no se sabe
  const getAccessLabel = ({ google, has_password: hasPassword }) => {
    if (!google) return hasPassword === false ? 'Sin contraseña válida' : 'Contraseña';
    if (hasPassword) return 'Google y contraseña';
    return hasPassword === false ? 'Solo Google' : 'Google (contraseña sin confirmar)';
  };

  const formatDate = (fecha) => fechaYHora(fecha) || 'Nunca';

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Usuarios</h1>
          <p>Roles, estado y forma de entrar</p>
        </div>
      </header>

      <dl className="cifras">
        <div><dt>En total</dt><dd>{stats.totalUsers}</dd></div>
        <div><dt>Clientes activos</dt><dd>{stats.activeCustomers}</dd></div>
        <div><dt>Administradores</dt><dd>{stats.totalAdmins}</dd></div>
        <div><dt>Nuevos en 7 días</dt><dd>{stats.newUsers}</dd></div>
      </dl>

      <div className="filtros">
        <div className="form-group ancho">
          <label className="form-label" htmlFor="u-search">Buscar</label>
          <input id="u-search" type="search" className="form-input" placeholder="Nombre o correo" value={filters.search} onChange={handleSearchChange} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="u-role">Rol</label>
          <select id="u-role" className="form-input" value={filters.role} onChange={(e) => handleFilterChange('role', e.target.value)}>
            <option value="all">Todos</option>
            <option value="customer">Clientes</option>
            <option value="delivery">Repartidores</option>
            <option value="restaurant">Restaurantes</option>
            <option value="admin">Administradores</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="u-status">Estado</label>
          <select id="u-status" className="form-input" value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)}>
            <option value="all">Todas</option>
            <option value="active">Activas</option>
            <option value="inactive">Inactivas</option>
          </select>
        </div>
      </div>

      {loading && users.length === 0 ? <Cargando texto="Cargando usuarios..." /> : users.length === 0 ? <Vacio icono="personas" titulo="Nadie coincide" texto="Prueba con otro nombre o quita los filtros." /> : (
        <div className="table-container">
          <table className="data-table apilable">
            <thead><tr><th>Nombre</th><th>Rol</th><th>Teléfono</th><th>Última vez</th><th>Cuenta</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="todo"><div className="usuario"><Inicial nombre={user.name} /><div><strong>{user.name}</strong><small>{user.email}</small></div></div></td>
                  <td data-l="Rol">{NOMBRE_ROL[user.role] ?? user.role}<small>{getAccessLabel(user)}</small></td>
                  <td data-l="Teléfono">{user.phone || 'Sin teléfono'}</td>
                  <td data-l="Última vez">{formatDate(user.last_login)}<small>Desde el {fechaCorta(user.created_at)}</small></td>
                  <td data-l="Cuenta">{getStatusBadge(user.is_active)}</td>
                  <td className="acciones">
                    <button className="btn-icon" onClick={() => handleViewDetails(user)} title="Ver detalles" aria-label={`Ver a ${user.name}`}><Icono nombre="ojo" /></button>
                    <button className="btn-icon" onClick={() => handleOpenRoleModal(user)} title="Cambiar rol" aria-label={`Cambiar el rol de ${user.name}`}><Icono nombre="llave" /></button>
                    <button className="btn-icon" onClick={() => handleToggleStatus(user)} title={user.is_active ? 'Desactivar' : 'Activar'} aria-label={`${user.is_active ? 'Desactivar' : 'Activar'} a ${user.name}`}><Icono nombre={user.is_active ? 'pausa' : 'reanudar'} /></button>
                    <button className="btn-icon" onClick={() => handleOpenDeleteModal(user)} title="Eliminar usuario" aria-label={`Eliminar a ${user.name}`}><Icono nombre="borrar" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pagination.totalPages > 1 && (
        <nav className="paginas" aria-label="Páginas">
          <button className="btn btn-outline btn-sm" onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))} disabled={pagination.page === 1}><Icono nombre="atras" /> Anterior</button>
          <span>Página {pagination.page} de {pagination.totalPages}, {pagination.total} usuarios</span>
          <button className="btn btn-outline btn-sm" onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))} disabled={pagination.page === pagination.totalPages}>Siguiente <Icono nombre="adelante" /></button>
        </nav>
      )}

      {showDetailsModal && selectedUser && (
        <Ventana titulo={selectedUser.name} onCerrar={() => setShowDetailsModal(false)}>
          <dl className="reclamos-datos">
            <div><dt>Correo</dt><dd>{selectedUser.email}</dd></div>
            <div><dt>Teléfono</dt><dd>{selectedUser.phone || 'Sin teléfono'}</dd></div>
            <div><dt>Rol</dt><dd>{NOMBRE_ROL[selectedUser.role] ?? selectedUser.role}</dd></div>
            <div><dt>Cuenta</dt><dd>{getStatusBadge(selectedUser.is_active)}</dd></div>
            <div><dt>Entra con</dt><dd>{getAccessLabel(selectedUser)}</dd></div>
            <div><dt>Número interno</dt><dd>{selectedUser.id}</dd></div>
            <div><dt>Se registró</dt><dd>{formatDate(selectedUser.created_at)}</dd></div>
            <div><dt>Última vez</dt><dd>{formatDate(selectedUser.last_login)}</dd></div>
          </dl>
          {selectedUser.role === 'customer' && (userOrderStats ? (
            <dl className="cifras usuario-cifras">
              <div><dt>Pedidos</dt><dd>{userOrderStats.totalOrders}</dd></div>
              <div><dt>Ha gastado</dt><dd>{dinero(userOrderStats.totalSpent)}</dd></div>
              <div><dt>Promedio</dt><dd>{dinero(userOrderStats.averageOrder)}</dd></div>
              <div><dt>Último pedido</dt><dd>{fechaCorta(userOrderStats.lastOrderDate) || 'Ninguno'}</dd></div>
            </dl>
          ) : <p className="panel-vacio">Cargando sus pedidos...</p>)}
        </Ventana>
      )}

      {showRoleModal && selectedUser && (
        <Dialogo titulo={`Rol de ${selectedUser.name}`} confirmar="Guardar cambios" onCerrar={() => setShowRoleModal(false)} onEnviar={handleChangeRole}>
          <p className="form-hint">{selectedUser.email}. Ahora es {(NOMBRE_ROL[selectedUser.role] ?? selectedUser.role).toLowerCase()}.</p>
          <div className="form-group">
            <label className="form-label" htmlFor="nuevo-rol">Nuevo rol</label>
            <select id="nuevo-rol" className="form-input" value={roleForm.role} onChange={(e) => setRoleForm({ ...roleForm, role: e.target.value })}>
              <option value="customer">Cliente</option>
              <option value="delivery">Repartidor</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="rol-notas">Notas <small>(opcional)</small></label>
            <textarea id="rol-notas" className="form-input" rows="3" placeholder="Motivo del cambio" value={roleForm.notes} onChange={(e) => setRoleForm({ ...roleForm, notes: e.target.value })} />
          </div>
        </Dialogo>
      )}

      {showDeleteModal && selectedUser && (
        <ModalConfirmacion titulo={`¿Eliminar a ${selectedUser.name}?`} confirmar="Eliminar usuario" peligro onConfirmar={handleDeleteUser} onCancelar={() => setShowDeleteModal(false)}>
          <p>{selectedUser.email}, {(NOMBRE_ROL[selectedUser.role] ?? selectedUser.role).toLowerCase()}. No se puede deshacer.</p>
        </ModalConfirmacion>
      )}
    </div>
  );
};

export default GestionUsuarios;
