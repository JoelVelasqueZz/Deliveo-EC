import { esAnterior, esRetiro } from '../utilidades/estado-pedido';
import { fechaCorta, fechaYHora, diaYHora, hora } from '../../compartido/utilidades/formato';

const ORDEN = ['pending', 'scheduled', 'placed', 'confirmed', 'preparing', 'ready', 'delivering', 'delivered'];

/** Los pasos de un pedido según su tipo, con la hora a la que ocurrió cada uno. */
const pasosDe = (o, propio) => [
  ['pending', propio ? 'Hiciste el pedido' : 'Pedido hecho', o.created_at],
  ...(esAnterior(o) ? [['confirmed', 'Pedido confirmado', o.confirmed_at]] : [
    ...(['card', 'transfer'].includes(o.payment_method) ? [['scheduled', 'Pago aprobado', o.payment_confirmed_at]] : []),
    ...(o.scheduled_for ? [['scheduled', 'Programado', null, `Para ${diaYHora(o.scheduled_for)}`]] : []),
    ['placed', 'Lo recibió el restaurante', o.placed_at]
  ]),
  ['preparing', 'En preparación', o.preparing_at],
  ['ready', esRetiro(o) ? 'Listo para retirar' : 'Listo para recoger', o.ready_at],
  ...(esRetiro(o) ? [] : [['delivering', 'En camino', o.picked_up_at]]),
  ['delivered', 'Entregado', o.delivered_at]
];

function LineaDeTiempo({ order, propio }) {
  const cancelado = order.status === 'cancelled';
  const actual = ORDEN.indexOf(order.status);
  const hecho = (estado, fecha) => (cancelado ? Boolean(fecha) : ORDEN.indexOf(estado) <= actual);
  const pasos = pasosDe(order, propio).filter(([estado, , fecha]) => !cancelado || hecho(estado, fecha));
  // La fecha solo hace falta si no es la del pedido
  const cuando = (fecha) => (fecha && fechaCorta(fecha) === fechaCorta(order.created_at) ? hora(fecha) : fechaYHora(fecha));
  const paso = (titulo, completo, texto, clase = '') => (
    <li key={titulo} className={`${completo ? 'hecho' : ''} ${clase}`}>
      <span>{titulo}</span>
      {completo && texto && <time>{texto}</time>}
    </li>
  );
  return (
    <ol className="historia">
      {pasos.map(([estado, titulo, fecha, texto]) => paso(titulo, hecho(estado, fecha), texto ?? cuando(fecha)))}
      {cancelado && paso('Cancelado', true, cuando(order.updated_at), 'cancelado')}
    </ol>
  );
}

export default LineaDeTiempo;
