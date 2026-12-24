// Lo que otros servicios pueden pedir a pagos. No se publica en el gateway.
const pool = require('../configuracion/base-de-datos');
const { EVENTOS } = require('../servicios/cobros');
const { rechazar, esUuid } = require('../servicios/interno');

// Lo que pasó con un pedido en ms3-pedidos
const recibirEvento = async (req) => {
  const { order_id: id, tipo, datos = {} } = req.body;
  if (!esUuid(id) || !Object.hasOwn(EVENTOS, tipo)) throw rechazar(400, 'Evento desconocido');
  await EVENTOS[tipo](id, datos);
};

// Se elimina la cuenta en ms1-autenticacion. Los cobros se conservan, sin decir de quién eran.
const olvidarUsuario = async (req) => {
  await pool.query('DELETE FROM saved_cards WHERE user_id = $1', [req.params.id]);
  await pool.query('UPDATE payments SET user_id = NULL WHERE user_id = $1', [req.params.id]);
};

module.exports = { recibirEvento, olvidarUsuario };
