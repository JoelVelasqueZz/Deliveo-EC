// El PIN que el cliente dicta al recibir su pedido.
const crypto = require('crypto');
const pool = require('../configuracion/base-de-datos');
const { CambioInvalido } = require('./estados');
const { PIN_INTENTOS } = require('./vistas');

const nuevoPin = () => String(crypto.randomInt(10000)).padStart(4, '0');

/**
 * Gasta un intento y compara. El intento se cuenta antes y en una sola operación:
 * así, muchas peticiones a la vez tampoco pasan de 5.
 * @param propio condición SQL que dice de quién es el pedido, con sus valores desde $2
 */
const comprobarPin = async (id, pin, propio, valores) => {
  const { rows: [order] } = await pool.query(`SELECT delivery_pin FROM orders WHERE id = $1 AND ${propio}`, [id, ...valores]);
  if (!order) throw new CambioInvalido(404, 'Pedido no encontrado');
  if (order.delivery_pin === null) return; // en la puerta, o un pedido anterior
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) throw new CambioInvalido(400, 'Pide al cliente su PIN de 4 dígitos');
  const { rows: [intento] } = await pool.query(
    `UPDATE orders SET pin_attempts = pin_attempts + 1 WHERE id = $1 AND ${propio} AND pin_attempts < ${PIN_INTENTOS}
     RETURNING delivery_pin, pin_attempts`, [id, ...valores]);
  const quedan = intento ? PIN_INTENTOS - intento.pin_attempts : 0;
  if (intento && crypto.timingSafeEqual(Buffer.from(intento.delivery_pin), Buffer.from(pin))) return;
  throw new CambioInvalido(quedan > 0 ? 400 : 423, quedan > 0
    ? `El PIN no es correcto. ${quedan === 1 ? 'Queda 1 intento' : `Quedan ${quedan} intentos`}`
    : 'Se agotaron los intentos. El cliente puede generar otro PIN desde su pedido');
};

module.exports = { nuevoPin, comprobarPin };
