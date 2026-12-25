import { Navigate } from 'react-router-dom';
import { Cargando } from './Vacio';
import { useAuth } from '../contexto/ContextoAutenticacion';

/**
 * Componente para proteger rutas que solo admins pueden acceder
 * Redirige a /menu si el usuario no es admin
 */
function RutaAdministrador({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <Cargando texto="Verificando permisos..." />;
  }

  // Si no está autenticado, redirigir a login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Si no es admin, redirigir a menu con mensaje
  if (user.role !== 'admin') {
    return (
      <Navigate
        to="/menu"
        replace
        state={{ error: 'No tienes permisos para acceder a esta página' }}
      />
    );
  }

  // Usuario es admin, mostrar el contenido
  return children;
}

export default RutaAdministrador;
