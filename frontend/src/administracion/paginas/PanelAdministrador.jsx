import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import { adminService } from '../api/administracion';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando } from '../../compartido/componentes/Vacio';
import { dinero } from '../../compartido/utilidades/formato';
import './PanelAdministrador.css';

const SECCIONES = [
  ['/admin/orders', 'comanda', 'Pedidos', 'Ver y hacer avanzar cualquier pedido'],
  ['/admin/restaurants', 'tienda', 'Restaurantes', 'Crear, suspender, comisión y cuentas'],
  ['/admin/menu', 'libro', 'Menús', 'Categorías, productos y extras'],
  ['/admin/coupons', 'cupon', 'Cupones', 'De la plataforma y de cada restaurante'],
  ['/admin/settlements', 'balanza', 'Liquidaciones', 'Restaurantes y efectivo de repartidores'],
  ['/admin/issues', 'megafono', 'Reclamos', 'Pedidos con algo que faltó o vino mal'],
  ['/admin/users', 'personas', 'Usuarios', 'Roles, estado y acceso'],
  ['/admin/reports', 'grafico', 'Reportes', 'Ventas en el tiempo, en PDF, Excel o CSV']
];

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
        setError('No se pudieron cargar las cifras');
      } finally {
        setLoading(false);
      }
    };

    loadDashboardStats();
  }, []);

  const { refunds, issues, settlements } = stats.todo;
  const pendientes = [
    refunds > 0 && ['/admin/orders?refunds=1', 'banco', refunds, refunds === 1 ? 'transferencia por devolver' : 'transferencias por devolver'],
    issues > 0 && ['/admin/issues', 'megafono', issues, issues === 1 ? 'reclamo por revisar' : 'reclamos por revisar'],
    settlements > 0 && ['/admin/settlements', 'balanza', settlements, settlements === 1 ? 'liquidación por saldar' : 'liquidaciones por saldar']
  ].filter(Boolean);

  if (loading) return <Cargando />;

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Hola, {user.name}</h1>
          {!error && <p>{pendientes.length ? 'Esto te espera hoy' : 'Sin reclamos, devoluciones ni liquidaciones por atender'}</p>}
        </div>
      </header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}

      {pendientes.length > 0 && (
        <div className="pendientes">
          {pendientes.map(([ruta, icono, cuantos, texto]) => <Link key={ruta} to={ruta}><Icono nombre={icono} /><span><strong>{cuantos}</strong> {texto}</span><Icono nombre="adelante" /></Link>)}
        </div>
      )}

      {!error && <dl className="cifras">
        <div><dt>Pedidos en total</dt><dd>{stats.totalOrders}</dd></div>
        <div><dt>Pedidos pendientes</dt><dd>{stats.pendingOrders}</dd></div>
        <div><dt>Ingresos totales</dt><dd>{dinero(stats.totalRevenue)}</dd></div>
        <div><dt>Comisión de la plataforma</dt><dd>{dinero(stats.commission)}</dd></div>
        <div><dt>Usuarios</dt><dd>{stats.totalUsers}</dd></div>
      </dl>}

      <nav className="accesos" aria-label="Secciones">
        {SECCIONES.map(([ruta, icono, nombre, detalle]) => <Link key={ruta} to={ruta}><Icono nombre={icono} /><span><strong>{nombre}</strong><small>{detalle}</small></span></Link>)}
      </nav>
    </div>
  );
}

export default PanelAdministrador;
