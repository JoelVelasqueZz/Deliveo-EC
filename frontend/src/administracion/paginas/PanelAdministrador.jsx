import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import { adminService } from '../api/administracion';
import './PanelAdministrador.css';

function PanelAdministrador() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    totalOrders: 0,
    pendingOrders: 0,
    totalRevenue: 0,
    totalUsers: 0,
    commission: 0,
    todo: {}
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadDashboardStats = async () => {
      try {
        setLoading(true);
        const data = await adminService.getDashboardStats();

        if (data.success && data.stats) {
          setStats({
            totalOrders: data.stats.totalOrders,
            pendingOrders: data.stats.pendingOrders,
            totalRevenue: data.stats.totalRevenue,
            totalUsers: data.stats.totalUsers,
            commission: Number(data.stats.platform.commission),
            todo: data.stats.todo
          });
        }
      } catch (err) {
        console.error('Error al cargar estadísticas:', err);
        setError('Error al cargar las estadísticas del dashboard');
      } finally {
        setLoading(false);
      }
    };

    loadDashboardStats();
  }, []);

  const { refunds, issues, settlements } = stats.todo;
  const pendientes = [
    refunds > 0 && ['/admin/orders?refunds=1', `↩️ ${refunds} ${refunds === 1 ? 'transferencia por devolver' : 'transferencias por devolver'}`],
    issues > 0 && ['/admin/issues', `📣 ${issues} ${issues === 1 ? 'reclamo por revisar' : 'reclamos por revisar'}`],
    settlements > 0 && ['/admin/settlements', `🧾 ${settlements} ${settlements === 1 ? 'liquidación por saldar' : 'liquidaciones por saldar'}`]
  ].filter(Boolean);

  if (loading) {
    return (
      <div className="dashboard-loading">
        <div className="loading-spinner loading-spinner-primary loading-spinner-xl"></div>
        <p className="text-lg text-muted mt-4">Cargando dashboard...</p>
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <div className="container container-7xl">
        {/* Error Alert */}
        {error && (
          <div className="alert alert-error animate-shake" style={{ marginBottom: '2rem' }}>
            <span>⚠️</span>
            <p>{error}</p>
          </div>
        )}

        {/* Header */}
        <div className="dashboard-header animate-fade-in-up">
          <div className="header-content">
            <div>
              <h1 className="heading-1">📊 Dashboard Admin</h1>
              <p className="text-lg text-muted">
                Bienvenido, <strong>{user.name}</strong>
              </p>
            </div>
            <div className="header-badge">
              <span className="admin-badge">👑 Administrador</span>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="stats-grid">
          <div className="stat-card card card-elevated animate-fade-in-up animate-delay-1">
            <div className="stat-icon stat-icon-primary">
              📦
            </div>
            <div className="stat-content">
              <p className="stat-label">Total de Pedidos</p>
              <p className="stat-value">{stats.totalOrders}</p>
            </div>
          </div>

          <div className="stat-card card card-elevated animate-fade-in-up animate-delay-2">
            <div className="stat-icon stat-icon-warning">
              ⏳
            </div>
            <div className="stat-content">
              <p className="stat-label">Pedidos Pendientes</p>
              <p className="stat-value">{stats.pendingOrders}</p>
            </div>
          </div>

          <div className="stat-card card card-elevated animate-fade-in-up animate-delay-3">
            <div className="stat-icon stat-icon-success">
              💰
            </div>
            <div className="stat-content">
              <p className="stat-label">Ingresos Totales</p>
              <p className="stat-value">${stats.totalRevenue.toFixed(2)}</p>
            </div>
          </div>

          <div className="stat-card card card-elevated animate-fade-in-up animate-delay-3">
            <div className="stat-icon stat-icon-primary">
              🏷️
            </div>
            <div className="stat-content">
              <p className="stat-label">Comisión de la Plataforma</p>
              <p className="stat-value">${stats.commission.toFixed(2)}</p>
            </div>
          </div>

          <div className="stat-card card card-elevated animate-fade-in-up animate-delay-4">
            <div className="stat-icon stat-icon-info">
              👥
            </div>
            <div className="stat-content">
              <p className="stat-label">Total de Usuarios</p>
              <p className="stat-value">{stats.totalUsers}</p>
            </div>
          </div>
        </div>

        {pendientes.length > 0 && (
          <div className="dashboard-todo" role="status">
            <strong>Te espera:</strong>
            {pendientes.map(([ruta, texto]) => <Link key={ruta} to={ruta}>{texto}</Link>)}
          </div>
        )}

        {/* Quick Actions */}
        <div className="quick-actions animate-fade-in-up animate-delay-5">
          <h2 className="section-title">⚡ Acciones Rápidas</h2>
          <div className="actions-grid">
            <Link to="/admin/orders" className="action-card">
              <div className="action-icon">📦</div>
              <div className="action-content">
                <h3 className="action-title">Gestionar Pedidos</h3>
                <p className="action-description">Ver y actualizar estados de pedidos</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>

            <Link to="/admin/restaurants" className="action-card">
              <div className="action-icon">🏪</div>
              <div className="action-content">
                <h3 className="action-title">Restaurantes</h3>
                <p className="action-description">Crear, suspender, comisión y cuentas</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>

            <Link to="/admin/menu" className="action-card">
              <div className="action-icon">🍔</div>
              <div className="action-content">
                <h3 className="action-title">Gestionar Menú</h3>
                <p className="action-description">Agregar, editar o eliminar productos</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>

            <Link to="/admin/coupons" className="action-card">
              <div className="action-icon">🎟️</div>
              <div className="action-content">
                <h3 className="action-title">Cupones</h3>
                <p className="action-description">De la plataforma y de cada restaurante</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>

            <Link to="/admin/settlements" className="action-card">
              <div className="action-icon">🧾</div>
              <div className="action-content">
                <h3 className="action-title">Liquidaciones</h3>
                <p className="action-description">Restaurantes y efectivo de repartidores</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>

            <Link to="/admin/issues" className="action-card">
              <div className="action-icon">📣</div>
              <div className="action-content">
                <h3 className="action-title">Reclamos</h3>
                <p className="action-description">Pedidos con algo que faltó o vino mal</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>

            <Link to="/admin/users" className="action-card">
              <div className="action-icon">👥</div>
              <div className="action-content">
                <h3 className="action-title">Gestionar Usuarios</h3>
                <p className="action-description">Administrar roles y permisos</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>

            <Link to="/admin/reports" className="action-card">
              <div className="action-icon">📊</div>
              <div className="action-content">
                <h3 className="action-title">Reportes</h3>
                <p className="action-description">Estadísticas y análisis</p>
              </div>
              <div className="action-arrow">→</div>
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}

export default PanelAdministrador;
