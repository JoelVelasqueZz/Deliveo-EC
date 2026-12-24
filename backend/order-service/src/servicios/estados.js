// Único lugar donde un pedido cambia de estado, con lo que eso implica para el pago y el cupón.
// Aquí se guarda si el pedido está pagado; el detalle del cobro es de payment-service, que se entera por eventos.
const pool = require('../config/database');
const { avisar } = require('./avisos');
const { guardarEvento, enviarPendientes } = require('./eventos');
const { responderFallo } = require('./interno');

class CambioInvalido extends Error {
  constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; }
}

const esEfectivo = (order) => !order.payment_method || order.payment_method === 'cash';

/** Lo que payment-service necesita para registrar un cobro que no hizo él. */
const datosDePago = ({ user_id, restaurant_id, total }) => ({ user_id, restaurant_id, total });

const alCancelar = async (client, order) => {
  // El cupón vuelve a estar disponible
  const usos = await client.query('DELETE FROM coupon_usage WHERE order_id = $1 RETURNING coupon_id', [order.id]);
  for (const { coupon_id } of usos.rows) {
    await client.query('UPDATE coupons SET current_uses = GREATEST(current_uses - 1, 0) WHERE id = $1', [coupon_id]);
  }
  // El reembolso de la tarjeta es simulado, como el cobro. La transferencia la tiene que devolver una persona.
  if (order.pagado) {
    const estado = order.payment_method === 'transfer' ? 'refund_pending' : 'refunded';
    await client.query('UPDATE orders SET payment_status = $1 WHERE id = $2', [estado, order.id]);
    await guardarEvento(client, order.id, 'reembolso', { estado });
  }
};

const alEntregar = async (client, order) => {
  if (!esEfectivo(order)) return;
  await client.query("UPDATE orders SET payment_status = 'completed', payment_confirmed_at = NOW() WHERE id = $1", [order.id]);
  await guardarEvento(client, order.id, 'efectivo_cobrado', datosDePago(order));
};

/**
 * Cambia el estado de un pedido y avisa al cliente.
 * @param revisar recibe el pedido (con .pagado) ya bloqueado y lanza CambioInvalido si no se puede
 * @param antes   opcional: algo más que guardar en la misma transacción
 */
const cambiarEstado = async (id, estado, { revisar, antes, por = null, notas = null }) => {
  const client = await pool.connect();
  let order;
  try {
    await client.query('BEGIN');
    const actual = await client.query(
      "SELECT *, COALESCE(payment_status = 'completed', false) AS pagado FROM orders WHERE id = $1 FOR UPDATE", [id]
    );
    if (actual.rows.length === 0) throw new CambioInvalido(404, 'Pedido no encontrado');
    const previo = actual.rows[0];
    revisar(previo);
    if (antes) await antes(client, previo);

    await client.query(
      `UPDATE orders SET status = $1::varchar, updated_at = NOW(),
              picked_up_at = CASE WHEN $1::varchar = 'delivering' THEN NOW() ELSE picked_up_at END
       WHERE id = $2`,
      [estado, id]
    );
    if (estado === 'cancelled') await alCancelar(client, previo);
    if (estado === 'delivered') await alEntregar(client, previo);

    // El trigger de la base ya creó la fila del historial: aquí se completa con quién lo hizo
    await client.query(
      `UPDATE order_status_history SET change_type = $2, changed_by = $3, notes = COALESCE($4, notes)
       WHERE id = (SELECT id FROM order_status_history WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)`,
      [id, por ? 'manual' : 'automatic', por, notas]
    );
    order = (await client.query('SELECT * FROM orders WHERE id = $1', [id])).rows[0];
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  await enviarPendientes(id);
  await avisar(order, estado);
  return order;
};

const responderError = (res, error, mensaje) => {
  if (error instanceof CambioInvalido) return res.status(error.codigo).json({ error: error.message });
  responderFallo(res, error, mensaje);
};

/** Un pedido con tarjeta o transferencia no avanza hasta que esté pagado. */
const exigirPago = (order) => {
  if (order.status === 'pending' && !esEfectivo(order) && !order.pagado) {
    throw new CambioInvalido(400, order.payment_method === 'transfer'
      ? 'Primero revisa el comprobante y confirma el pago de la transferencia'
      : 'El cliente todavía no ha pagado este pedido');
  }
};

const TERMINADOS = { delivered: 'entregado', cancelled: 'cancelado' };
const revisarCambioDeAdmin = (estado) => (order) => {
  if (TERMINADOS[order.status]) throw new CambioInvalido(400, `Este pedido ya está ${TERMINADOS[order.status]} y no se puede cambiar`);
  if (order.status === estado) throw new CambioInvalido(400, 'El pedido ya está en ese estado');
  if (order.status === 'delivering' && estado !== 'cancelled') throw new CambioInvalido(400, 'El pedido ya está en camino: solo se puede cancelar');
  if (estado !== 'cancelled') exigirPago(order);
};

// ---------- Lo que llega de payment-service ----------

const PAGADO = "payment_status = 'completed', payment_confirmed_at = NOW()";

/** Cobro aprobado. Devuelve 'cancelado' si el pedido se canceló mientras tanto: entonces hay que devolver el dinero. */
const registrarPago = async (id) => {
  try {
    await cambiarEstado(id, 'confirmed', {
      revisar: (o) => { if (o.status !== 'pending') throw new CambioInvalido(409, 'El pedido ya avanzó'); },
      antes: (client) => client.query(`UPDATE orders SET ${PAGADO} WHERE id = $1`, [id])
    });
    return 'aplicado';
  } catch (error) {
    if (!(error instanceof CambioInvalido) || error.codigo !== 409) throw error;
  }
  const { rows: [order] } = await pool.query(
    `UPDATE orders SET
       payment_confirmed_at = CASE WHEN payment_status = 'pending' AND status <> 'cancelled' THEN NOW() ELSE payment_confirmed_at END,
       payment_status = CASE WHEN payment_status <> 'pending' THEN payment_status WHEN status = 'cancelled' THEN 'refunded' ELSE 'completed' END
     WHERE id = $1 RETURNING status`, [id]
  );
  return order.status === 'cancelled' ? 'cancelado' : 'aplicado';
};

/** Un administrador devolvió el dinero: el pedido queda cancelado. */
const registrarReembolso = async (id, { por }) => {
  try {
    await cambiarEstado(id, 'cancelled', {
      revisar: (o) => { if (o.status === 'cancelled') throw new CambioInvalido(409, 'El pedido ya estaba cancelado'); },
      antes: async (client, o) => {
        await client.query("UPDATE orders SET payment_status = 'refunded' WHERE id = $1", [id]);
        o.pagado = false; // ya está devuelto: no hay que pedir otro reembolso
      },
      por,
      notas: 'Pago reembolsado por un administrador'
    });
  } catch (error) {
    if (!(error instanceof CambioInvalido) || error.codigo !== 409) throw error;
    await pool.query("UPDATE orders SET payment_status = 'refunded' WHERE id = $1", [id]);
  }
  return 'aplicado';
};

module.exports = { cambiarEstado, CambioInvalido, responderError, revisarCambioDeAdmin, datosDePago, registrarPago, registrarReembolso };
