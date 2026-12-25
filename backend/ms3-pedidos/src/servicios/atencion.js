// Aceptar, rechazar y terminar un pedido. Lo hace el restaurante, o un administrador en su lugar.
const pool = require('../configuracion/base-de-datos');
const { cambiarEstado, CambioInvalido, esAnterior } = require('./estados');
const { comoEstan } = require('./restaurantes');
const { paraAdmin } = require('./vistas');
const { esUuid } = require('./interno');
const { MINUTOS_PARA_ACEPTAR, MINUTOS_DE_REPARTO, enMinutos } = require('./tiempos');

const MAX_PREPARACION = 180;

/** Cuándo estará listo y cuándo llegaría. Un programado no se adelanta a su hora. */
const estimar = (order, minutos) => {
  const reparto = order.fulfillment === 'pickup' ? 0 : MINUTOS_DE_REPARTO;
  const listo = enMinutos(minutos);
  const programado = order.scheduled_for && enMinutos(-reparto, order.scheduled_for);
  const lista = programado && programado > listo ? programado : listo;
  return { lista, entrega: enMinutos(reparto, lista) };
};

/**
 * @param minutos de preparación. Si la cocina está ocupada, se suman los minutos extra que puso el restaurante
 * @param revisar para comprobar de quién es el pedido
 */
const aceptar = async (id, { minutos, restaurantId, rol, por, revisar, notas }) => {
  if (!Number.isInteger(minutos) || minutos < 1 || minutos > MAX_PREPARACION) {
    throw new CambioInvalido(400, `Indica los minutos de preparación, entre 1 y ${MAX_PREPARACION}`);
  }
  const estado = await comoEstan([restaurantId]).catch(() => new Map()); // si el menú no responde, se acepta sin los extra
  const total = minutos + (estado.get(restaurantId)?.minutos_extra ?? 0);
  return cambiarEstado(id, 'preparing', {
    rol, por, notas, revisar: (o) => {
      if (revisar) revisar(o);
      if (o.status === 'placed' && Date.now() - new Date(o.placed_at) >= MINUTOS_PARA_ACEPTAR * 60 * 1000) {
        throw new CambioInvalido(400, `Pasaron ${MINUTOS_PARA_ACEPTAR} minutos sin respuesta y el pedido ya no se puede aceptar`);
      }
    },
    antes: async (client, o) => {
      if (esAnterior(o)) return;
      const { lista, entrega } = estimar(o, total);
      await client.query('UPDATE orders SET prep_minutes = $2, estimated_ready_at = $3, estimated_delivery = $4 WHERE id = $1', [id, total, lista, entrega]);
    }
  });
};

/** Un administrador hace avanzar el pedido como lo haría el restaurante, o lo cancela con un motivo. */
const avanzarComoSoporte = async (id, { status, notes, prep_minutes: minutos }, userId) => {
  if (['delivering', 'delivered'].includes(status)) {
    throw new CambioInvalido(400, 'Solo quien entrega puede marcar un pedido como "en camino" o "entregado". Márcalo como "Listo"');
  }
  if (!['confirmed', 'preparing', 'ready', 'cancelled'].includes(status)) throw new CambioInvalido(400, 'Estado inválido');
  const { rows: [order] } = esUuid(id) ? await pool.query('SELECT restaurant_id FROM orders WHERE id = $1', [id]) : { rows: [] };
  if (!order) throw new CambioInvalido(404, 'Pedido no encontrado');
  const nota = typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 300) : null;
  const quien = { rol: 'admin', por: userId };
  if (status === 'cancelled') return paraAdmin(await cambiarEstado(id, status, { ...quien, motivo: nota ?? 'Lo canceló un administrador' }));
  const notas = nota ?? 'Cambio manual por administrador';
  if (status !== 'preparing') return paraAdmin(await cambiarEstado(id, status, { ...quien, notas }));
  const { minutos: habituales = 30, minutos_extra: extra = 0 } = (await comoEstan([order.restaurant_id]).catch(() => new Map())).get(order.restaurant_id) ?? {};
  return paraAdmin(await aceptar(id, { ...quien, notas, minutos: minutos ?? habituales - extra, restaurantId: order.restaurant_id }));
};

module.exports = { aceptar, avanzarComoSoporte };
