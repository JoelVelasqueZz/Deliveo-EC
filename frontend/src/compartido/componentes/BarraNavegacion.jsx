import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexto/ContextoAutenticacion';
import { useCart } from '../contexto/ContextoCarrito';
import CampanaNotificaciones from './CampanaNotificaciones';
import Icono from './Icono';
import Logo from './Logo';
import { BarraAbajo, MenuCuenta } from './MenuCuenta';
import { panelDe } from '../utilidades/inicio';

/** La cabecera de la parte del cliente. En el celular, lo principal pasa a la barra de abajo. */
function BarraNavegacion() {
  const { user } = useAuth();
  const { getItemCount, canOrder } = useCart();
  const { pathname } = useLocation();
  const panel = panelDe(user);
  const enCarrito = getItemCount();
  const compra = user && canOrder;

  const enlaces = [
    ['/menu', 'Restaurantes', 'tienda'],
    ...(compra ? [['/orders', 'Mis pedidos', 'comanda'], ['/promociones', 'Promociones', 'cupon'], ['/favorites', 'Favoritos', 'corazon']] : []),
    ...(panel ? [[panel, 'Mi panel', 'grafico']] : []),
  ];
  const abajo = [
    ['/menu', 'Restaurantes', 'tienda'],
    ...(compra ? [['/orders', 'Pedidos', 'comanda']] : []),
    ...(canOrder ? [['/cart', 'Carrito', 'bolsa', enCarrito]] : []),
    ...(compra && !panel ? [['/favorites', 'Favoritos', 'corazon']] : []),
    ...(panel ? [[panel, 'Mi panel', 'grafico']] : []),
    ...(user ? [] : [['/login', 'Entrar', 'persona']]),
  ];

  return (
    <>
      <header className="cabecera">
        <div className="contenedor">
          <Link to="/" className="cabecera-logo" aria-label="Deliveo EC, inicio"><Logo /></Link>
          <nav className="cabecera-enlaces" aria-label="Principal">
            {enlaces.map(([ruta, texto]) => <Link key={ruta} to={ruta} aria-current={pathname === ruta ? 'page' : undefined}>{texto}</Link>)}
          </nav>
          <div className="cabecera-lado">
            {canOrder && (
              <Link to="/cart" className="cabecera-carrito" data-carrito="" aria-label={`Carrito, ${enCarrito} ${enCarrito === 1 ? 'producto' : 'productos'}`}>
                <Icono nombre="bolsa" /> <span>Carrito</span>{enCarrito > 0 && <b>{enCarrito}</b>}
              </Link>
            )}
            {user ? <><CampanaNotificaciones /><MenuCuenta /></> : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm">Iniciar sesión</Link>
                <Link to="/register" className="btn btn-primary btn-sm">Registrarse</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <BarraAbajo enlaces={abajo} />
    </>
  );
}

export default BarraNavegacion;
