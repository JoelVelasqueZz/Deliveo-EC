// Lo que ocurre con el paso del tiempo. Corre al arrancar y cada minuto: si los servicios estuvieron
// apagados, al volver se pone al día. Repetirlo no cambia nada, porque cada cambio comprueba el estado del pedido.
const pool = require('../configuracion/base-de-datos');
const { cambiarSiSigue, NO_DISPONIBLE, HORA_PASADA, SIN_HORARIO } = require('./estados');
const { MINUTOS_PARA_ACEPTAR, MINUTOS_ANTES } = require('./tiempos');
const { comoEstan, restauranteDe } = require('./restaurantes');
const { cerrarSemanas } = require('./liquidaciones');

const NUEVO = 'fulfillment IS NOT NULL'; // los pedidos anteriores a la sesión 5 no se cancelan solos
const SIN_ACEPTAR = ['pending', 'scheduled', 'placed'];

const cancelar = async (id, desde, motivo) => {
  if (await cambiarSiSigue(id, desde, 'cancelled', { motivo })) console.log(`Pedido ${id}: cancelado por el sistema`);
};

/** Lo que se les pasó la hora. No necesita a nadie más: se revisa primero, para no mandar al restaurante algo vencido. */
const cancelarVencidos = async () => {
  const { rows } = await pool.query(
    `SELECT id, status FROM orders WHERE ${NUEVO} AND (
       (status = 'placed' AND placed_at <= NOW() - MAKE_INTERVAL(mins => $1))
       OR (status IN ('pending', 'scheduled') AND scheduled_for <= NOW()))`, [MINUTOS_PARA_ACEPTAR]);
  for (const { id, status } of rows) {
    await cancelar(id, [status], {
      placed: `El restaurante no respondió en ${MINUTOS_PARA_ACEPTAR} minutos`,
      pending: HORA_PASADA,
      scheduled: 'No pudimos enviar tu pedido al restaurante antes de la hora que elegiste'
    }[status]);
  }
};

const cancelarPorSuspension = async (restaurantId) => {
  const { rows } = await pool.query(`SELECT id FROM orders WHERE ${NUEVO} AND restaurant_id = $1 AND status = ANY($2)`, [restaurantId, SIN_ACEPTAR]);
  for (const { id } of rows) await cancelar(id, SIN_ACEPTAR, NO_DISPONIBLE);
};

/** Por si la suspensión llegó con este servicio apagado. */
const revisarSuspendidos = async () => {
  const { rows } = await pool.query(`SELECT DISTINCT restaurant_id AS id FROM orders WHERE ${NUEVO} AND status = ANY($1)`, [SIN_ACEPTAR]);
  for (const [id, r] of await comoEstan(rows.map((o) => o.id))) if (r.status !== 'active') await cancelarPorSuspension(id);
};

const enviarProgramados = async () => {
  const { rows } = await pool.query(
    `SELECT id, restaurant_id, scheduled_for FROM orders
     WHERE status = 'scheduled' AND scheduled_for > NOW() AND scheduled_for <= NOW() + MAKE_INTERVAL(mins => $1)`, [MINUTOS_ANTES]);
  for (const order of rows) {
    // Una pausa no lo detiene: el restaurante decide si lo acepta
    if ((await restauranteDe(order))?.abierto_entonces) await cambiarSiSigue(order.id, ['scheduled'], 'placed', { notas: 'Enviado al restaurante una hora antes' });
    else await cancelar(order.id, ['scheduled'], SIN_HORARIO);
  }
};

/** Los avisos en vivo solo sirven para ponerse al día después de un corte breve. */
const limpiarEventos = () => pool.query("DELETE FROM order_events WHERE created_at < NOW() - INTERVAL '1 day'");

const TAREAS = [cancelarVencidos, revisarSuspendidos, enviarProgramados, cerrarSemanas, limpiarEventos];
let enCurso = false;
/** Si una falla, por ejemplo porque el menú no responde, las demás siguen y esa se reintenta en un minuto. */
const revisarPedidos = async () => {
  if (enCurso) return;
  enCurso = true;
  for (const tarea of TAREAS) await tarea().catch((error) => console.error(`Error en ${tarea.name}:`, error.message));
  enCurso = false;
};

const iniciarTareas = () => {
  revisarPedidos();
  setInterval(revisarPedidos, 60 * 1000);
};

module.exports = { iniciarTareas, revisarPedidos, cancelarPorSuspension };
