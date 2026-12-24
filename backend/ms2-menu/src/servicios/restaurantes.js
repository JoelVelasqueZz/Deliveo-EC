// La ficha de un restaurante con sus horarios, y qué parte de ella ve cada quien.
const pool = require('../configuracion/base-de-datos');
const { estadoActual } = require('./horarios');
const { pedir } = require('./interno');

// Si un administrador crea algo sin decir dónde, va al primer restaurante
const PRIMER_RESTAURANTE = '(SELECT id FROM restaurants ORDER BY created_at, id LIMIT 1)';

/** Restaurantes con sus turnos en "hours". El filtro es SQL escrito en el código, nunca lo que llega en una petición. */
const buscarRestaurantes = async (filtro = 'true', valores = [], db = pool) => (await db.query(
  `SELECT r.*, COALESCE((
     SELECT json_agg(json_build_object('day_of_week', h.day_of_week, 'opens', to_char(h.opens, 'HH24:MI'), 'closes', to_char(h.closes, 'HH24:MI'))
                     ORDER BY h.day_of_week, h.opens)
     FROM restaurant_hours h WHERE h.restaurant_id = r.id), '[]'::json) AS hours
   FROM restaurants r WHERE ${filtro} ORDER BY r.created_at, r.name`, valores)).rows;

const restaurantePorId = async (id, db = pool) => (await buscarRestaurantes('r.id = $1', [id], db))[0];

const cocinaOcupada = (r, ahora) => Boolean(r.busy_until && new Date(r.busy_until) > ahora);
/** Lo que tarda ahora mismo, contando si la cocina está ocupada. */
const minutosDe = (r, ahora = new Date()) => r.prep_minutes + (cocinaOcupada(r, ahora) ? r.busy_minutes : 0);

const SIN_CALIFICACIONES = { restaurantes: {}, productos: {} };
let guardadas = { hasta: 0, datos: SIN_CALIFICACIONES };
/** Las calificaciones son de pedidos. Si no responde, el menú funciona igual, sin estrellas. */
const calificaciones = async () => {
  if (guardadas.hasta < Date.now()) {
    const datos = await pedir('orders', '/calificaciones', { espera: 1500 }).catch(() => guardadas.datos);
    guardadas = { hasta: Date.now() + 30 * 1000, datos };
  }
  return guardadas.datos;
};

/** Lo que ve cualquiera. La comisión no está aquí. */
const paraTodos = (r, notas = SIN_CALIFICACIONES, ahora = new Date()) => ({
  id: r.id,
  name: r.name,
  description: r.description,
  cuisine: r.cuisine,
  image_url: r.image_url,
  address: r.address,
  city: r.city,
  delivery_fee: Number(r.delivery_fee),
  tax_rate: Number(r.tax_rate),
  min_order: Number(r.min_order),
  prep_minutes: minutosDe(r, ahora),
  is_busy: cocinaOcupada(r, ahora),
  rating: notas.restaurantes[r.id]?.promedio ?? null,
  rating_count: notas.restaurantes[r.id]?.total ?? 0,
  ...estadoActual(r, r.hours, ahora)
});

/** Lo que ven el propio restaurante y el administrador. */
const paraPanel = (r, notas, ahora = new Date()) => ({
  ...paraTodos(r, notas, ahora),
  status: r.status,
  commission_rate: Number(r.commission_rate),
  base_prep_minutes: r.prep_minutes,
  busy_until: cocinaOcupada(r, ahora) ? r.busy_until : null,
  busy_minutes: r.busy_minutes,
  pause_reason: r.pause_reason,
  hours: r.hours,
  created_at: r.created_at
});

module.exports = { PRIMER_RESTAURANTE, buscarRestaurantes, restaurantePorId, minutosDe, calificaciones, paraTodos, paraPanel };
