import { esAnterior, esRetiro } from '../utilidades/estado-pedido';
import { fechaYHora, diaYHora } from '../../compartido/utilidades/formato';

const ORDEN = ['pending', 'scheduled', 'placed', 'confirmed', 'preparing', 'ready', 'delivering', 'delivered'];

/** Los pasos de un pedido según su tipo, con la hora a la que ocurrió cada uno. */
const pasosDe = (o) => [
  ['pending', '📝 Pedido recibido', o.created_at],
  ...(esAnterior(o) ? [['confirmed', '✅ Pedido confirmado', o.confirmed_at]] : [
    ...(['card', 'transfer'].includes(o.payment_method) ? [['scheduled', '💳 Pago aprobado', o.payment_confirmed_at]] : []),
    ...(o.scheduled_for ? [['scheduled', '🗓️ Programado', null, `Para ${diaYHora(o.scheduled_for)}`]] : []),
    ['placed', '🔔 Lo recibió el restaurante', o.placed_at]
  ]),
  ['preparing', '👨‍🍳 En preparación', o.preparing_at],
  ['ready', esRetiro(o) ? '📦 Listo para retirar' : '📦 Listo para recoger', o.ready_at],
  ...(esRetiro(o) ? [] : [['delivering', '🚚 En camino', o.picked_up_at]]),
  ['delivered', '🎉 Entregado', o.delivered_at]
];

function LineaDeTiempo({ order }) {
  const cancelado = order.status === 'cancelled';
  const actual = ORDEN.indexOf(order.status);
  const hecho = (estado, fecha) => (cancelado ? Boolean(fecha) : ORDEN.indexOf(estado) <= actual);
  const pasos = pasosDe(order).filter(([estado, , fecha]) => !cancelado || hecho(estado, fecha));
  const paso = (titulo, completo, texto) => (
    <div key={titulo} className={`timeline-step ${completo ? 'completed' : ''}`}>
      <div className="timeline-dot"></div>
      <div className="timeline-content">
        <p className="timeline-title">{titulo}</p>
        {completo && texto && <p className="timeline-date">{texto}</p>}
      </div>
    </div>
  );
  return (
    <div className="order-timeline">
      {pasos.map(([estado, titulo, fecha, texto]) => paso(titulo, hecho(estado, fecha), texto ?? fechaYHora(fecha)))}
      {cancelado && paso('❌ Cancelado', true, fechaYHora(order.updated_at))}
    </div>
  );
}

export default LineaDeTiempo;
