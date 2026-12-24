// Lo que otros servicios pueden pedir a pagos. No se publica en el gateway.
const express = require('express');
const router = express.Router();
const pool = require('../configuracion/base-de-datos');
const { EVENTOS } = require('../servicios/cobros');
const { exigirClaveInterna, ruta, rechazar, esUuid } = require('../servicios/interno');

router.use(exigirClaveInterna);

// Lo que pasó con un pedido en ms3-pedidos
router.post('/eventos', ruta(async (req) => {
  const { order_id: id, tipo, datos = {} } = req.body;
  if (!esUuid(id) || !Object.hasOwn(EVENTOS, tipo)) throw rechazar(400, 'Evento desconocido');
  await EVENTOS[tipo](id, datos);
}));

// Se elimina la cuenta en ms1-autenticacion. Los cobros se conservan, sin decir de quién eran.
router.delete('/usuarios/:id', ruta(async (req) => {
  await pool.query('DELETE FROM saved_cards WHERE user_id = $1', [req.params.id]);
  await pool.query('UPDATE payments SET user_id = NULL WHERE user_id = $1', [req.params.id]);
}));

module.exports = router;
