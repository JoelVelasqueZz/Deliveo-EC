import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexto/ContextoAutenticacion';
import CampanaNotificaciones from './CampanaNotificaciones';
import Icono from './Icono';
import Logo from './Logo';
import { BarraAbajo, MenuCuenta } from './MenuCuenta';
import { panelDe } from '../utilidades/inicio';

// Los primeros caben en la barra de abajo del celular; el resto va en "Más"
const ENLACES = {
  restaurant: { nombre: 'Restaurante', caben: 4, lista: [['/restaurant/orders', 'Pedidos', 'comanda'], ['/restaurant/menu', 'Menú', 'libro'], ['/restaurant/sales', 'Ventas', 'grafico'], ['/restaurant/reviews', 'Reseñas', 'estrella'], ['/restaurant/coupons', 'Cupones', 'cupon'], ['/restaurant/settings', 'Horario', 'reloj']] },
  delivery: { nombre: 'Reparto', caben: 3, lista: [['/delivery/available-orders', 'Disponibles', 'paquete'], ['/delivery/my-deliveries', 'Mis entregas', 'moto'], ['/delivery/earnings', 'Ganancias', 'efectivo']] },
  admin: { nombre: 'Administración', caben: 4, lista: [['/admin/dashboard', 'Resumen', 'casa'], ['/admin/orders', 'Pedidos', 'comanda'], ['/admin/issues', 'Reclamos', 'megafono'], ['/admin/reports', 'Reportes', 'grafico'], ['/admin/restaurants', 'Restaurantes', 'tienda'], ['/admin/menu', 'Menús', 'libro'], ['/admin/users', 'Usuarios', 'personas'], ['/admin/coupons', 'Cupones', 'cupon'], ['/admin/settlements', 'Liquidaciones', 'balanza']] },
};

/** El marco de quien trabaja con la app: barra lateral en la computadora y barra de abajo en el celular. */
function MarcoPanel() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { nombre, caben, lista } = ENLACES[user.role];
  return (
    <>
      <header className="lateral">
        <div className="lateral-cabeza">
          <Link to={panelDe(user)} aria-label={`Deliveo EC, ${nombre}`}><Logo tamano={28} /></Link>
          <CampanaNotificaciones />
        </div>
        <nav aria-label={nombre}>
          {lista.map(([ruta, texto, icono]) => <Link key={ruta} to={ruta} aria-current={pathname === ruta ? 'page' : undefined}><Icono nombre={icono} /> {texto}</Link>)}
        </nav>
        <MenuCuenta arriba />
      </header>
      <BarraAbajo enlaces={lista.slice(0, caben)} resto={lista.slice(caben)} textoCuenta={lista.length > caben ? 'Más' : 'Cuenta'} />
    </>
  );
}

export default MarcoPanel;
