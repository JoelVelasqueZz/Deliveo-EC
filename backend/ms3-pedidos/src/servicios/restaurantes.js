// Los restaurantes son de ms2-menu. Aquí se le pregunta cómo están antes de cobrar o de mandarles un pedido.
const { pedir } = require('./interno');

/** Map de id a su estado actual. "motivo" dice por qué no recibe pedidos ahora; null si los recibe. */
const comoEstan = async (ids) => {
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) return new Map();
  const { restaurantes } = await pedir('menu', '/restaurantes/consulta', { metodo: 'POST', cuerpo: { consultas: unicos.map((id) => ({ id })) } });
  return new Map(restaurantes.map((r) => [r.id, r]));
};

/** El restaurante de un pedido, con abierto_entonces si el pedido es programado. */
const restauranteDe = async ({ restaurant_id: id, scheduled_for: cuando }) => {
  const { restaurantes: [r] } = await pedir('menu', '/restaurantes/consulta', { metodo: 'POST', cuerpo: { consultas: [{ id, cuando: cuando ?? undefined }] } });
  return r;
};

module.exports = { comoEstan, restauranteDe };
