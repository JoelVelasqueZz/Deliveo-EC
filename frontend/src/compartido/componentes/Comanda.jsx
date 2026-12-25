import { useEffect, useRef } from 'react';
import Icono from './Icono';
import { esRetiro, estadoPedido, numeroDe } from '../../pedidos/utilidades/estado-pedido';
import { dinero } from '../utilidades/formato';

const ORDEN = ['pending', 'scheduled', 'placed', 'confirmed', 'preparing', 'ready', 'delivering', 'delivered'];
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Por dónde va el pedido, de un vistazo. Las horas de cada paso están en LineaDeTiempo. */
export function Avance({ order }) {
  const retiro = esRetiro(order);
  const actual = ORDEN.indexOf(order.status);
  if (['pending', 'scheduled', 'cancelled'].includes(order.status)) return null; // todavía no llega a la cocina, o ya no llegará
  const etapas = [['placed', 'Recibido'], ['preparing', 'En cocina'], ['ready', 'Listo'], ...(retiro ? [] : [['delivering', 'En camino']]), ['delivered', retiro ? 'Retirado' : 'Entregado']];
  const enCurso = etapas.findLastIndex(([e]) => ORDEN.indexOf(e) <= actual);
  return (
    <ol className="avance" aria-label={`Estado: ${estadoPedido(order.status).texto}`}>
      {etapas.map(([estado, texto], i) => (
        <li key={estado} className={i < enCurso || order.status === 'delivered' ? 'hecha' : i === enCurso ? 'actual' : ''} aria-current={i === enCurso ? 'step' : undefined}>{texto}</li>
      ))}
    </ol>
  );
}

/** Los platos de la comanda. Sirve para lo que ve el cliente (con precios) y para lo que ve la cocina. */
export const Platos = ({ items, precios }) => (
  <ul className="comanda-platos">
    {items.map((item, i) => (
      <li key={i}>
        <b>{item.quantity}</b>
        <span>
          {item.product_name ?? item.name}
          {item.extras?.length > 0 && <small>con {item.extras.map((e) => (e.name ? `${e.name}${precios ? ` (+${dinero(e.price)})` : ''}` : e)).join(', ')}</small>}
          {precios && item.quantity > 1 && <small>{dinero(item.unit_price)} cada uno</small>}
        </span>
        {precios && <em>{dinero(item.subtotal)}</em>}
      </li>
    ))}
  </ul>
);

/** Lo que nadie puede pasar por alto: "sin cebolla", "cobra en efectivo", la hora de un programado. */
export const Nota = ({ icono = 'nota', children }) => <p className="comanda-nota"><Icono nombre={icono} /><span>{children}</span></p>;

/**
 * El pedido dibujado como una comanda de cocina: la misma pieza para los cuatro roles.
 * "lado" va arriba a la derecha (la cuenta atrás, el estado), "talon" es la parte que se corta (el PIN).
 */
function Comanda({ order, sub, lado, tono = '', avance = true, talon, pie, children, nivel = 'h3' }) {
  const Titulo = nivel;
  const ref = useRef(null);
  const antes = useRef(order.status);
  // Al cambiar de estado, la comanda corre un poco por el riel
  useEffect(() => {
    if (antes.current !== order.status && !quieto()) ref.current?.animate([{ transform: 'translateX(-14px)', opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    antes.current = order.status;
  }, [order.status]);

  return (
    <article ref={ref} className={`comanda ${tono ? `comanda-${tono}` : ''}`}>
      <div className="comanda-papel">
        <header className="comanda-cabeza">
          <div>
            <Titulo>{numeroDe(order)}</Titulo>
            {sub && <p>{sub}</p>}
          </div>
          {lado}
        </header>
        {avance && <Avance order={order} />}
        {children}
        {pie && <footer className="comanda-pie">{pie}</footer>}
      </div>
      {talon && <div className="comanda-talon">{talon}</div>}
    </article>
  );
}

export default Comanda;
