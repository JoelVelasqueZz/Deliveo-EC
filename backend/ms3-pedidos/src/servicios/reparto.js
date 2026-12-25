// Lo que un repartidor hace con un pedido que aceptó: recogerlo y entregarlo.
const { cambiarEstado, CambioInvalido } = require('./estados');
const { comprobarPin } = require('./pin');
const { paraRepartidor } = require('./vistas');
const { esUuid } = require('./interno');

const avanzarReparto = async (id, estado, { courierId, pin }) => {
  if (!['delivering', 'delivered'].includes(estado)) throw new CambioInvalido(400, 'No puedes poner ese estado');
  if (!esUuid(id)) throw new CambioInvalido(404, 'Pedido no encontrado');
  if (estado === 'delivered') await comprobarPin(id, pin, "delivery_person_id = $2 AND status = 'delivering'", [courierId]);
  const order = await cambiarEstado(id, estado, {
    rol: 'delivery',
    por: courierId,
    revisar: (o) => { if (o.delivery_person_id !== courierId) throw new CambioInvalido(404, 'Pedido no encontrado o no asignado a ti'); }
  });
  return paraRepartidor(order);
};

module.exports = { avanzarReparto };
