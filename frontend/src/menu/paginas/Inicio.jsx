import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { menuService } from '../api/menu';
import TarjetaRestaurante from '../componentes/TarjetaRestaurante';
import Comanda, { Platos } from '../../compartido/componentes/Comanda';
import Icono from '../../compartido/componentes/Icono';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import './Restaurantes.css';
import './Inicio.css';

const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ETAPAS = ['placed', 'preparing', 'ready', 'delivering'];
const PLATOS = [{ quantity: 1, name: 'Ceviche mixto', extras: ['canguil'] }, { quantity: 2, name: 'Encebollado' }];

/** Un pedido de ejemplo que avanza una vez, para enseñar lo que se verá después de pedir. */
function ComandaDeEjemplo() {
  const [etapa, setEtapa] = useState(quieto ? 3 : 0);
  useEffect(() => {
    if (etapa === ETAPAS.length - 1) return undefined;
    const espera = setTimeout(() => setEtapa(etapa + 1), 1300);
    return () => clearTimeout(espera);
  }, [etapa]);
  return (
    <div className="inicio-comanda" aria-hidden="true">
      <Comanda order={{ id: '7e1b90ab', order_type: 'delivery', status: ETAPAS[etapa] }} tono="activa" nivel="p" sub="Limón Marinero"><Platos items={PLATOS} /></Comanda>
    </div>
  );
}

function Inicio() {
  const { user } = useAuth();
  const [restaurantes, setRestaurantes] = useState([]);

  useEffect(() => {
    menuService.getRestaurants({}).then((datos) => setRestaurantes(datos.restaurants))
      .catch((error) => console.error('Error al cargar restaurantes:', error?.message)); // la portada se ve igual sin ellos
  }, []);

  return (
    <div className="inicio">
      <section className="inicio-portada">
        <div className="contenedor">
          <div className="inicio-texto">
            {user && <p className="inicio-saludo">Hola, {user.name}</p>}
            <h1>De la cocina a tu mesa, sin perderle la pista</h1>
            <p>Pide en los restaurantes de tu ciudad y mira cómo avanza tu pedido hasta que lo tienes en la mano.</p>
            <div className="inicio-botones">
              <Link to="/menu" className="btn btn-lg btn-maracuya">Ver restaurantes</Link>
              {!user && <Link to="/register" className="btn btn-lg btn-sobre-mora">Crear una cuenta</Link>}
            </div>
          </div>
          <div className="inicio-foto">
            <img src="/imagenes/portadas/limon-marinero.webp" alt="Un ceviche de camarón servido con limón y canguil" width="1600" height="900" />
            <ComandaDeEjemplo />
          </div>
        </div>
      </section>

      {restaurantes.length > 0 && (
        <section className="contenedor inicio-seccion">
          <div className="pagina-cabeza">
            <h2>¿Qué se te antoja?</h2>
            <Link to="/menu" className="volver">Ver todos <Icono nombre="adelante" /></Link>
          </div>
          <div className="locales">{restaurantes.slice(0, 3).map((r) => <TarjetaRestaurante key={r.id} restaurante={r} />)}</div>
        </section>
      )}

      <section className="contenedor inicio-seccion inicio-razones">
        <h2>Pedir sin sorpresas</h2>
        <dl>
          <div>
            <dt><Icono nombre="comanda" /> Ves cada paso</dt>
            <dd>El restaurante acepta, cocina y entrega tu pedido, y tu pantalla cambia al mismo tiempo que la suya.</dd>
          </div>
          <div>
            <dt><Icono nombre="candado" /> Se entrega con tu PIN</dt>
            <dd>Cada pedido tiene cuatro números que solo conoces tú. Los dictas cuando ya tienes la comida en la mano.</dd>
          </div>
          <div>
            <dt><Icono nombre="calendario" /> Ahora o más tarde</dt>
            <dd>Pide para este momento o prográmalo hasta con 7 días. A domicilio o para retirar en el local.</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

export default Inicio;
