import { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './compartido/contexto/ContextoAutenticacion';
import { CartProvider } from './compartido/contexto/ContextoCarrito';
import BarraNavegacion from './compartido/componentes/BarraNavegacion';
import MarcoPanel from './compartido/componentes/MarcoPanel';
import PieDePagina from './compartido/componentes/PieDePagina';
import Avisos from './compartido/componentes/Avisos';
import { Cargando, Vacio } from './compartido/componentes/Vacio';

// Importar páginas
import Inicio from './menu/paginas/Inicio';
import IniciarSesion from './cuenta/paginas/IniciarSesion';
import Registro from './cuenta/paginas/Registro';
import OlvideContrasena from './cuenta/paginas/OlvideContrasena';
import RestablecerContrasena from './cuenta/paginas/RestablecerContrasena';
import Restaurantes from './menu/paginas/Restaurantes';
import PaginaRestaurante from './menu/paginas/PaginaRestaurante';
import DetalleProducto from './menu/paginas/DetalleProducto';
import Carrito from './pago/paginas/Carrito';
import FinalizarCompra from './pago/paginas/FinalizarCompra';
import MisPedidos from './pedidos/paginas/MisPedidos';
import DetallePedido from './pedidos/paginas/DetallePedido';
import Perfil from './cuenta/paginas/Perfil';
import Favoritos from './menu/paginas/Favoritos';
import Promociones from './menu/paginas/Promociones';
import Notificaciones from './compartido/paginas/Notificaciones';
import EntradaGoogle from './cuenta/paginas/EntradaGoogle';

// Importar componentes
import RutaAdministrador from './compartido/componentes/RutaAdministrador';
import ModalCuponBienvenida from './menu/componentes/ModalCuponBienvenida';
import { enPanel, inicioDe } from './compartido/utilidades/inicio';

// Los paneles se descargan al entrar en ellos: quien pide comida no baja los reportes del administrador
const PanelAdministrador = lazy(() => import('./administracion/paginas/PanelAdministrador'));
const GestionPedidos = lazy(() => import('./administracion/paginas/GestionPedidos'));
const GestionMenu = lazy(() => import('./administracion/paginas/GestionMenu'));
const GestionRestaurantes = lazy(() => import('./administracion/paginas/GestionRestaurantes'));
const GestionUsuarios = lazy(() => import('./administracion/paginas/GestionUsuarios'));
const Reportes = lazy(() => import('./administracion/paginas/Reportes'));
const GestionCupones = lazy(() => import('./administracion/paginas/GestionCupones'));
const Liquidaciones = lazy(() => import('./administracion/paginas/Liquidaciones'));
const Reclamos = lazy(() => import('./administracion/paginas/Reclamos'));
const PedidosDisponibles = lazy(() => import('./repartidor/paginas/PedidosDisponibles'));
const MisEntregas = lazy(() => import('./repartidor/paginas/MisEntregas'));
const Ganancias = lazy(() => import('./repartidor/paginas/Ganancias'));
const PedidosRestaurante = lazy(() => import('./restaurante/paginas/PedidosRestaurante'));
const MenuRestaurante = lazy(() => import('./restaurante/paginas/MenuRestaurante'));
const AjustesRestaurante = lazy(() => import('./restaurante/paginas/AjustesRestaurante'));
const VentasRestaurante = lazy(() => import('./restaurante/paginas/VentasRestaurante'));
const CuponesRestaurante = lazy(() => import('./restaurante/paginas/CuponesRestaurante'));
const ResenasRestaurante = lazy(() => import('./restaurante/paginas/ResenasRestaurante'));

// Componente para rutas protegidas
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <Cargando />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

// Rutas de un solo rol: el repartidor o el restaurante. Los permisos de verdad los comprueba cada servicio
function RutaDeRol({ rol, children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return user.role === rol ? children : <Navigate to="/menu" replace />;
}

// Componente para rutas públicas (solo para usuarios no autenticados)
function PublicRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <Cargando />;
  }

  if (user) {
    return <Navigate to={inicioDe(user)} replace />;
  }

  return children;
}

// Cada página nueva se ve desde arriba
function IrArriba() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function AppRoutes() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const panel = enPanel(user, pathname);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);

  useEffect(() => {
    // Verificar si el usuario está autenticado y si ya vio el modal
    if (user?.role === 'customer') {
      const hasSeenModal = localStorage.getItem(`welcome_coupon_seen_${user.id}`);
      if (!hasSeenModal) {
        // Mostrar modal después de un pequeño delay para mejor UX
        const timer = setTimeout(() => {
          setShowWelcomeModal(true);
        }, 1000);
        return () => clearTimeout(timer);
      }
    }
  }, [user]);

  const handleCloseWelcomeModal = () => {
    setShowWelcomeModal(false);
  };

  return (
    <div className={panel ? 'app app-panel' : 'app'}>
      <a className="saltar" href="#contenido">Ir al contenido</a>
      <IrArriba />
      {panel ? <MarcoPanel /> : <BarraNavegacion />}
      <ModalCuponBienvenida
        isOpen={showWelcomeModal}
        onClose={handleCloseWelcomeModal}
      />
      <main id="contenido">
      <Suspense fallback={<Cargando />}>
      <Routes>
        {/* Rutas públicas */}
        <Route path="/" element={<Inicio />} />
        <Route path="/menu" element={<Restaurantes />} />
        <Route path="/restaurants/:id" element={<PaginaRestaurante />} />
        <Route path="/product/:id" element={<DetalleProducto />} />

        {/* Rutas de autenticación (solo para no autenticados) */}
        <Route 
          path="/login" 
          element={
            <PublicRoute>
              <IniciarSesion />
            </PublicRoute>
          } 
        />
        <Route
          path="/register"
          element={
            <PublicRoute>
              <Registro />
            </PublicRoute>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <PublicRoute>
              <OlvideContrasena />
            </PublicRoute>
          }
        />
        <Route
          path="/reset-password"
          element={
            <PublicRoute>
              <RestablecerContrasena />
            </PublicRoute>
          }
        />
        
        {/* Ruta de callback de Google OAuth */}
        <Route
          path="/auth/google/success"
          element={
            <PublicRoute>
              <EntradaGoogle />
            </PublicRoute>
          }
        />

        {/* Rutas protegidas (requieren autenticación) */}
        <Route 
          path="/cart" 
          element={
            <ProtectedRoute>
              <Carrito />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/checkout" 
          element={
            <ProtectedRoute>
              <FinalizarCompra />
            </ProtectedRoute>
          } 
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute>
              <MisPedidos />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <ProtectedRoute>
              <DetallePedido />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Perfil />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <Notificaciones />
            </ProtectedRoute>
          }
        />
        <Route
          path="/favorites"
          element={
            <ProtectedRoute>
              <Favoritos />
            </ProtectedRoute>
          }
        />
        <Route
          path="/promociones"
          element={
            <ProtectedRoute>
              <Promociones />
            </ProtectedRoute>
          }
        />

        {/* Rutas de Admin (Solo para usuarios con rol admin) */}
        <Route
          path="/admin/dashboard"
          element={
            <RutaAdministrador>
              <PanelAdministrador />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <RutaAdministrador>
              <GestionPedidos />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/menu"
          element={
            <RutaAdministrador>
              <GestionMenu />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/restaurants"
          element={
            <RutaAdministrador>
              <GestionRestaurantes />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/users"
          element={
            <RutaAdministrador>
              <GestionUsuarios />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <RutaAdministrador>
              <Reportes />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/coupons"
          element={
            <RutaAdministrador>
              <GestionCupones />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/issues"
          element={
            <RutaAdministrador>
              <Reclamos />
            </RutaAdministrador>
          }
        />
        <Route
          path="/admin/settlements"
          element={
            <RutaAdministrador>
              <Liquidaciones />
            </RutaAdministrador>
          }
        />

        {/* Rutas de Repartidor (Solo para usuarios con rol delivery) */}
        <Route
          path="/delivery/available-orders"
          element={
            <RutaDeRol rol="delivery">
              <PedidosDisponibles />
            </RutaDeRol>
          }
        />
        <Route
          path="/restaurant/sales"
          element={
            <RutaDeRol rol="restaurant">
              <VentasRestaurante />
            </RutaDeRol>
          }
        />
        <Route
          path="/restaurant/reviews"
          element={
            <RutaDeRol rol="restaurant">
              <ResenasRestaurante />
            </RutaDeRol>
          }
        />
        <Route
          path="/restaurant/coupons"
          element={
            <RutaDeRol rol="restaurant">
              <CuponesRestaurante />
            </RutaDeRol>
          }
        />
        <Route
          path="/delivery/my-deliveries"
          element={
            <RutaDeRol rol="delivery">
              <MisEntregas />
            </RutaDeRol>
          }
        />
        <Route path="/delivery/earnings" element={<RutaDeRol rol="delivery"><Ganancias /></RutaDeRol>} />

        {/* Panel de cada restaurante */}
        <Route path="/restaurant/orders" element={<RutaDeRol rol="restaurant"><PedidosRestaurante /></RutaDeRol>} />
        <Route path="/restaurant/menu" element={<RutaDeRol rol="restaurant"><MenuRestaurante /></RutaDeRol>} />
        <Route path="/restaurant/settings" element={<RutaDeRol rol="restaurant"><AjustesRestaurante /></RutaDeRol>} />

        {/* Ruta 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      </main>
      <PieDePagina />
      <Avisos />
    </div>
  );
}

// Componente 404
function NotFound() {
  return (
    <Vacio icono="buscar" titulo="No encontramos esta página" texto="Puede que el enlace esté mal escrito o que ya no exista.">
      <Link to="/menu" className="btn btn-primary">Ver restaurantes</Link>
      <Link to="/" className="btn btn-secondary">Ir al inicio</Link>
    </Vacio>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <CartProvider>
          <AppRoutes />
        </CartProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;