import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexto/ContextoAutenticacion';
import { NOMBRE_ROL, enPanel, panelDe } from '../utilidades/inicio';
import Icono from './Icono';
import Ventana from './Ventana';

const iniciales = (nombre) => (nombre ?? '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '·';
export const Inicial = ({ nombre }) => <span className="inicial" aria-hidden="true">{iniciales(nombre)}</span>;

/** Quién entró y a dónde puede ir. Se usa en el menú de la cabecera y en la hoja del celular. */
function Opciones({ enlaces = [] }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const salir = async () => { await logout(); navigate('/'); };
  const panel = panelDe(user);
  const fijos = [
    ['/profile', 'Mi perfil', 'persona'],
    ['/notifications', 'Notificaciones', 'campana'],
    ...(user.role === 'customer' || user.role === 'admin' ? [['/orders', 'Mis pedidos', 'comanda'], ['/favorites', 'Mis favoritos', 'corazon'], ['/promociones', 'Promociones', 'cupon']] : []),
    ...(panel && !enPanel(user, pathname) ? [[panel, 'Ir a mi panel', 'grafico']] : []),
    ...(panel && enPanel(user, pathname) ? [['/menu', 'Ver los restaurantes', 'tienda']] : []),
  ];
  return (
    <>
      <div className="cuenta-quien">
        <Inicial nombre={user.name} />
        <div>
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          <span className="badge">{NOMBRE_ROL[user.role]}</span>
        </div>
      </div>
      <nav className="cuenta-enlaces" aria-label="Tu cuenta">
        {[...enlaces, ...fijos].map(([ruta, texto, icono]) => <Link key={ruta} to={ruta} aria-current={pathname === ruta ? 'page' : undefined}><Icono nombre={icono} /> {texto}</Link>)}
        <button type="button" onClick={salir}><Icono nombre="salir" /> Cerrar sesión</button>
      </nav>
    </>
  );
}

/** El menú que se abre desde el nombre. "arriba" lo abre hacia arriba (barra lateral). */
export function MenuCuenta({ arriba }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => { setAbierto(false); }, [pathname]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e) => {
      if (e.type === 'keydown' ? e.key !== 'Escape' : ref.current?.contains(e.target)) return;
      if (e.type === 'keydown' && ref.current?.contains(document.activeElement)) ref.current.querySelector('button').focus();
      setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', fuera);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', fuera); };
  }, [abierto]);
  return (
    <div className={`cuenta ${arriba ? 'cuenta-arriba' : ''}`} ref={ref}>
      <button type="button" className="cuenta-boton" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <Inicial nombre={user.name} /> <span className="cuenta-nombre">{user.name || 'Mi cuenta'}</span> <Icono nombre="abajo" />
      </button>
      {abierto && <div className="cuenta-menu"><Opciones /></div>}
    </div>
  );
}

/** La barra de abajo del celular. Lo que no cabe va en la última pestaña. */
export function BarraAbajo({ enlaces, resto, textoCuenta = 'Cuenta' }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [abierta, setAbierta] = useState(false);
  useEffect(() => { setAbierta(false); }, [pathname]);
  return (
    <>
      <nav className="barra-abajo" aria-label="Principal">
        {enlaces.map(([ruta, texto, icono, cuantos]) => (
          <Link key={ruta} to={ruta} aria-current={pathname === ruta ? 'page' : undefined} data-carrito={ruta === '/cart' ? '' : undefined}>
            <span className="con-cuenta"><Icono nombre={icono} />{cuantos > 0 && <b>{cuantos}</b>}</span>{texto}
          </Link>
        ))}
        {user && <button type="button" onClick={() => setAbierta(true)}><Icono nombre={resto?.length ? 'puntos' : 'persona'} />{textoCuenta}</button>}
      </nav>
      {abierta && <Ventana titulo={textoCuenta === 'Más' ? 'Más opciones' : 'Tu cuenta'} onCerrar={() => setAbierta(false)}><Opciones enlaces={resto} /></Ventana>}
    </>
  );
}
