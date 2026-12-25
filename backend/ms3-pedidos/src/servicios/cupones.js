// Crear y cambiar cupones. Los de un restaurante los paga él; los demás, la plataforma. Eso se fija al crearlos.
const pool = require('../configuracion/base-de-datos');
const { esFecha } = require('./fechas');
const { rechazar } = require('./interno');

const TIPOS = ['percentage', 'fixed', 'free_shipping'];
const CAMPOS = `id, restaurant_id, code, name, description, type, value, min_amount, max_discount, day_of_week, is_weekend_only,
  trigger_type, valid_from::date::text AS valid_from, valid_until::date::text AS valid_until, max_uses_per_user, max_uses_total, current_uses, active, created_at`;

const esMonto = (v, min, max) => typeof v === 'number' && v >= min && v <= max && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const esEntero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const exigir = (condicion, mensaje) => { if (!condicion) throw rechazar(400, mensaje); };

/** Comprueba cómo quedaría el cupón entero, así un cambio parcial no lo deja a medias. */
const revisar = (c) => {
  exigir(typeof c.name === 'string' && c.name && c.name.length <= 100, 'Escribe el nombre del cupón, de hasta 100 letras');
  exigir(c.description === null || (typeof c.description === 'string' && c.description.length <= 300), 'La descripción es demasiado larga');
  exigir(TIPOS.includes(c.type), 'Elige el tipo de cupón');
  if (c.type === 'percentage') exigir(esMonto(c.value, 1, 100), 'El porcentaje va de 1 a 100');
  if (c.type === 'fixed') exigir(esMonto(c.value, 0.01, 500), 'El descuento va de $0.01 a $500');
  exigir(c.min_amount === null || esMonto(c.min_amount, 0, 500), 'La compra mínima va de $0 a $500');
  exigir(c.max_discount === null || esMonto(c.max_discount, 0.01, 500), 'El descuento máximo va de $0.01 a $500');
  exigir(c.day_of_week === null || esEntero(c.day_of_week, 0, 6), 'El día no es válido');
  exigir(typeof c.is_weekend_only === 'boolean' && !(c.is_weekend_only && c.day_of_week !== null), 'Elige un día o los fines de semana, no los dos');
  exigir(esEntero(c.max_uses_per_user, 1, 100), 'Los usos por persona van de 1 a 100');
  exigir(c.max_uses_total === null || esEntero(c.max_uses_total, 1, 100000), 'Los usos en total van de 1 a 100000');
  exigir((c.valid_from === null || esFecha(c.valid_from)) && (c.valid_until === null || esFecha(c.valid_until)), 'Las fechas no son válidas');
  exigir(!c.valid_from || !c.valid_until || c.valid_from <= c.valid_until, 'El cupón termina antes de empezar');
  exigir(typeof c.active === 'boolean', 'Indica si el cupón está activo');
};

/** El envío gratis no lleva valor, y el tope solo tiene sentido en un porcentaje. */
const soloLoSuyo = (c) => {
  if (c.type === 'free_shipping') c.value = 0;
  if (c.type !== 'percentage') c.max_discount = null;
};

const VACIO = {
  description: null, min_amount: null, max_discount: null, day_of_week: null, is_weekend_only: false,
  valid_from: null, valid_until: null, max_uses_per_user: 1, max_uses_total: null, active: true
};
const EDITABLES = ['name', 'value', ...Object.keys(VACIO)];
const elegir = (datos, campos) => Object.fromEntries(campos.filter((c) => datos[c] !== undefined).map((c) => [c, typeof datos[c] === 'string' ? datos[c].trim() || null : datos[c]]));

const guardar = async (consulta, valores) => {
  try {
    return (await pool.query(consulta, valores)).rows[0];
  } catch (error) {
    if (error.code === '23505') throw rechazar(409, 'Ese código ya existe. Prueba con otro');
    throw error;
  }
};
const valoresDe = (c) => [c.name, c.description, c.value, c.min_amount, c.max_discount, c.day_of_week, c.is_weekend_only, c.valid_from, c.valid_until, c.max_uses_per_user, c.max_uses_total, c.active];
const HASTA = (n) => `$${n}::date + INTERVAL '1 day' - INTERVAL '1 second'`; // vale el último día entero

/** Los de un restaurante, o todos si alcance es null. Los de compensación no se gestionan aquí. */
const listar = async (alcance) => (await pool.query(
  `SELECT ${CAMPOS} FROM coupons WHERE user_id IS NULL AND ($1::uuid IS NULL OR restaurant_id = $1) ORDER BY active DESC, created_at DESC`, [alcance])).rows;

/** @param restaurantId quién lo ofrece y lo paga; null si es la plataforma */
const crear = async (datos, restaurantId) => {
  const cupon = { ...VACIO, ...elegir(datos, [...EDITABLES, 'code', 'type']) };
  if (typeof cupon.code === 'string') cupon.code = cupon.code.toUpperCase();
  exigir(typeof cupon.code === 'string' && /^[A-Z0-9]{3,20}$/.test(cupon.code), 'El código lleva de 3 a 20 letras y números, sin espacios');
  soloLoSuyo(cupon);
  revisar(cupon);
  exigir(!datos.first_purchase || !restaurantId, 'Solo la plataforma ofrece cupones de primera compra');
  return guardar(
    `INSERT INTO coupons (name, description, value, min_amount, max_discount, day_of_week, is_weekend_only, valid_from, valid_until, max_uses_per_user, max_uses_total, active, code, type, restaurant_id, trigger_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, ${HASTA(9)}, $10, $11, $12, $13, $14, $15, $16) RETURNING ${CAMPOS}`,
    [...valoresDe(cupon), cupon.code, cupon.type, restaurantId, datos.first_purchase === true ? 'first_purchase' : null]);
};

/** Cambia lo que se puede cambiar: ni el código, ni el tipo, ni quién lo paga. */
const cambiar = async (id, datos, alcance) => {
  const { rows: [actual] } = await pool.query(`SELECT ${CAMPOS} FROM coupons WHERE id = $1 AND user_id IS NULL AND ($2::uuid IS NULL OR restaurant_id = $2)`, [id, alcance]);
  if (!actual) throw rechazar(404, 'Cupón no encontrado');
  const numero = (v) => (v === null ? null : Number(v));
  const cupon = { ...actual, value: numero(actual.value), min_amount: numero(actual.min_amount), max_discount: numero(actual.max_discount), is_weekend_only: actual.is_weekend_only ?? false, ...elegir(datos, EDITABLES) };
  soloLoSuyo(cupon);
  revisar(cupon);
  return guardar(
    `UPDATE coupons SET name = $1, description = $2, value = $3, min_amount = $4, max_discount = $5, day_of_week = $6, is_weekend_only = $7,
       valid_from = $8::date, valid_until = ${HASTA(9)}, max_uses_per_user = $10, max_uses_total = $11, active = $12, updated_at = NOW()
     WHERE id = $13 RETURNING ${CAMPOS}`, [...valoresDe(cupon), id]);
};

module.exports = { listar, crear, cambiar };
