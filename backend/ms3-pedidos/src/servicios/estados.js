// Único lugar donde un pedido cambia de estado, con lo que eso implica para el pago y el cupón.
// Aquí se guarda si el pedido está pagado; el detalle del cobro es de ms4-pagos, que se entera por eventos.
const pool = require('../configuracion/base-de-datos');
const { avisar } = require('./avisos');
const { guardarEvento, enviarPendientes } = require('./eventos');
const { responderFallo } = require('./interno');
const { restauranteDe } = require('./restaurantes');
const { anotarCambio } = require('./eventos-vivo');
const comprobantes = require('./comprobantes');
const { MINUTOS_ANTES } = require('./tiempos');

class CambioInvalido extends Error {
  constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; }
}

const esEfectivo = (order) => !order.payment_method || order.payment_method === 'cash';
/** Hecho antes de que hubiera varios restaurantes: sin reparto del dinero, sin PIN y con el estado "confirmed". */
const esAnterior = (order) => order.fulfillment === null;

// ---------- Quién puede hacer cada cambio ----------

const enUnoDe = (...estados) => (o) => estados.includes(o.status);
const AVANCE_ANTERIOR = ['pending', 'confirmed', 'preparing', 'ready'];
const avanzaAnterior = (estado) => (o) => esAnterior(o) && AVANCE_ANTERIOR.includes(o.status)
  && AVANCE_ANTERIOR.indexOf(o.status) < AVANCE_ANTERIOR.indexOf(estado) && (o.status !== 'pending' || esEfectivo(o) || o.pagado);
const esperaAlRestaurante = (o) => o.status === 'placed' || (esAnterior(o) && o.status === 'confirmed');

const QUIEN_PUEDE = {
  customer: {
    cancelled: (o) => enUnoDe('pending', 'scheduled', 'placed')(o) || (esAnterior(o) && o.status === 'confirmed'),
    // Los nuevos los entrega el repartidor o el restaurante, con PIN
    delivered: (o) => esAnterior(o) && o.status === 'delivering'
  },
  restaurant: {
    preparing: esperaAlRestaurante,
    cancelled: esperaAlRestaurante,
    ready: enUnoDe('preparing'),
    delivered: (o) => o.status === 'ready' && o.fulfillment === 'pickup'
  },
  delivery: {
    delivering: (o) => o.status === 'ready' && o.fulfillment !== 'pickup',
    delivered: enUnoDe('delivering')
  },
  // Soporte: hace avanzar un pedido como lo haría el restaurante, nunca hacia atrás. No puede entregar.
  admin: {
    confirmed: avanzaAnterior('confirmed'),
    preparing: (o) => o.status === 'placed' || avanzaAnterior('preparing')(o),
    ready: (o) => o.status === 'preparing' || avanzaAnterior('ready')(o),
    cancelled: (o) => !enUnoDe('delivered', 'cancelled')(o)
  },
  system: {
    confirmed: (o) => esAnterior(o) && o.status === 'pending',
    scheduled: enUnoDe('pending'),
    placed: enUnoDe('pending', 'scheduled'),
    cancelled: enUnoDe('pending', 'scheduled', 'placed')
  }
};
const puedeCambiar = (rol, order, estado) => Object.hasOwn(QUIEN_PUEDE[rol], estado) && QUIEN_PUEDE[rol][estado](order);

const NOMBRES = {
  pending: 'pendiente de pago', scheduled: 'programado', placed: 'esperando al restaurante', confirmed: 'confirmado', preparing: 'en preparación',
  ready: 'listo', delivering: 'en camino', delivered: 'entregado', cancelled: 'cancelado'
};
const noSePuede = (order) => (order.status === 'pending' && order.payment_method === 'transfer'
  ? 'Primero revisa el comprobante y confirma el pago de la transferencia'
  : `Este pedido está ${NOMBRES[order.status]} y no admite ese cambio`);

// ---------- Lo que trae cada cambio ----------

/** Lo que ms4-pagos necesita para registrar un cobro que no hizo él. */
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
  } else if (order.payment_method === 'transfer' && order.payment_status === 'pending' && comprobantes.existe(order.id)) {
    // Dice que pagó y nadie lo comprobó: un administrador mira si el dinero llegó y lo devuelve
    await client.query("UPDATE orders SET payment_status = 'refund_review' WHERE id = $1", [order.id]);
  }
};

const alEntregar = async (client, order) => {
  if (!esEfectivo(order)) return;
  await client.query("UPDATE orders SET payment_status = 'completed', payment_confirmed_at = NOW() WHERE id = $1", [order.id]);
  await guardarEvento(client, order.id, 'efectivo_cobrado', datosDePago(order));
};

/**
 * Cambia el estado de un pedido y avisa a quien corresponda.
 * @param rol     quién lo hace: customer, restaurant, delivery, admin o system. Decide si puede (QUIEN_PUEDE)
 * @param por     su id, para el historial
 * @param revisar opcional: recibe el pedido (con .pagado) ya bloqueado y lanza CambioInvalido, por ejemplo si no es suyo
 * @param antes   opcional: algo más que guardar en la misma transacción
 * @param notas   para el historial
 * @param motivo  al cancelar: lo que lee el cliente
 */
const cambiarEstado = async (id, estado, { rol, por = null, revisar, antes, notas = null, motivo = null }) => {
  const client = await pool.connect();
  let order;
  let previo;
  try {
    await client.query('BEGIN');
    const actual = await client.query(
      "SELECT *, COALESCE(payment_status = 'completed', false) AS pagado FROM orders WHERE id = $1 FOR UPDATE", [id]
    );
    if (actual.rows.length === 0) throw new CambioInvalido(404, 'Pedido no encontrado');
    [previo] = actual.rows;
    if (revisar) revisar(previo);
    if (!puedeCambiar(rol, previo, estado)) throw new CambioInvalido(400, noSePuede(previo));
    if (antes) await antes(client, previo);

    await client.query(
      `UPDATE orders SET status = $1::varchar, updated_at = NOW(),
              picked_up_at = CASE WHEN $1::varchar = 'delivering' THEN NOW() ELSE picked_up_at END,
              cancelled_by = CASE WHEN $1::varchar = 'cancelled' THEN $3 ELSE cancelled_by END,
              cancel_reason = CASE WHEN $1::varchar = 'cancelled' THEN $4 ELSE cancel_reason END
       WHERE id = $2`,
      [estado, id, rol === 'delivery' ? null : rol, motivo]
    );
    if (estado === 'cancelled') await alCancelar(client, previo);
    if (estado === 'delivered') await alEntregar(client, previo);

    // El trigger de la base ya creó la fila del historial: aquí se completa con quién lo hizo
    await client.query(
      `UPDATE order_status_history SET change_type = $2, changed_by = $3, notes = COALESCE($4, notes)
       WHERE id = (SELECT id FROM order_status_history WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)`,
      [id, por ? 'manual' : 'automatic', por, notas ?? motivo]
    );
    order = (await client.query('SELECT * FROM orders WHERE id = $1', [id])).rows[0];
    await anotarCambio(client, order, { previo, paraRepartidores: order.fulfillment !== 'pickup' && (estado === 'ready' || previo.status === 'ready') });
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  await enviarPendientes(id);
  await avisar(order, estado, previo.status);
  return order;
};

const responderError = (res, error, mensaje) => {
  if (error instanceof CambioInvalido) return res.status(error.codigo).json({ error: error.message });
  responderFallo(res, error, mensaje);
};

/** Un cambio que puede perder la carrera contra otro sin que sea un problema. Devuelve si se hizo. */
const cambiarSiSigue = async (id, previo, estado, opciones) => {
  try {
    await cambiarEstado(id, estado, {
      rol: 'system', ...opciones,
      revisar: (o) => { if (!previo.includes(o.status)) throw new CambioInvalido(409, 'El pedido cambió'); }
    });
    return true;
  } catch (error) {
    if (!(error instanceof CambioInvalido)) throw error;
    return false;
  }
};

// ---------- Después de pagar ----------

const NO_DISPONIBLE = 'El restaurante dejó de estar disponible en la plataforma';
const HORA_PASADA = 'Llegó la hora que elegiste sin que se aprobara el pago';
const SIN_HORARIO = 'El restaurante cambió su horario y estará cerrado a la hora que elegiste';

/** A dónde va un pedido pagado: { estado } o, si ya no se puede atender, { estado: 'cancelled', motivo }. */
const destinoAlPagar = (order, restaurante, ahora = Date.now()) => {
  if (esAnterior(order)) return { estado: 'confirmed' };
  if (restaurante?.status !== 'active') return { estado: 'cancelled', motivo: NO_DISPONIBLE };
  if (!order.scheduled_for) {
    return restaurante.motivo ? { estado: 'cancelled', motivo: restaurante.motivo } : { estado: 'placed' };
  }
  const hora = new Date(order.scheduled_for).getTime();
  if (hora <= ahora) return { estado: 'cancelled', motivo: HORA_PASADA };
  if (!restaurante.abierto_entonces) return { estado: 'cancelled', motivo: SIN_HORARIO };
  return { estado: hora - ahora <= MINUTOS_ANTES * 60 * 1000 ? 'placed' : 'scheduled' };
};

const PAGADO = "payment_status = 'completed', payment_confirmed_at = NOW()";

/**
 * El pago quedó aprobado: el pedido sigue su camino, o se cancela y se devuelve si ya no se puede atender.
 * Si el menú no responde no se decide nada: lanza el error y se reintenta.
 */
const aprobarPago = async (id, { por = null, revisar, alPagar, notas = null }) => {
  const { rows: [order] } = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
  if (!order) throw new CambioInvalido(404, 'Pedido no encontrado');
  const destino = destinoAlPagar(order, esAnterior(order) ? null : await restauranteDe(order));
  const { estado } = destino;
  const motivo = destino.motivo && (order.scheduled_for || destino.motivo === NO_DISPONIBLE
    ? destino.motivo : `Cuando se aprobó el pago ya no se podía atender. ${destino.motivo}`);
  return cambiarEstado(id, estado, {
    rol: 'system', por, motivo, notas: motivo ?? notas,
    revisar: (o) => {
      if (revisar) revisar(o);
      if (o.status !== 'pending') throw new CambioInvalido(409, 'El pedido ya avanzó');
    },
    antes: async (client, o) => {
      await client.query(`UPDATE orders SET ${PAGADO} WHERE id = $1`, [id]);
      if (alPagar) await alPagar(client, o);
      o.pagado = true; // si el destino es "cancelado", hay que devolverlo
    }
  });
};

/** Cobro con tarjeta aprobado en ms4-pagos. Devuelve 'cancelado' si hay que devolver el dinero. */
const registrarPago = async (id) => {
  try {
    const order = await aprobarPago(id, {});
    return order.status === 'cancelled' ? 'cancelado' : 'aplicado';
  } catch (error) {
    if (!(error instanceof CambioInvalido) || error.codigo !== 409) throw error;
  }
  // Se canceló mientras se cobraba, o es el mismo aviso otra vez
  const { rows: [order] } = await pool.query(
    `UPDATE orders SET
       payment_confirmed_at = CASE WHEN payment_status = 'pending' AND status <> 'cancelled' THEN NOW() ELSE payment_confirmed_at END,
       payment_status = CASE WHEN payment_status <> 'pending' THEN payment_status WHEN status = 'cancelled' THEN 'refunded' ELSE 'completed' END
     WHERE id = $1 RETURNING status`, [id]
  );
  return order.status === 'cancelled' ? 'cancelado' : 'aplicado';
};

/**
 * Un administrador devuelve el dinero y el pedido queda cancelado. Uno entregado no se toca: ya repartió su dinero.
 * Devuelve 'aplicado' o 'entregado'.
 */
const registrarReembolso = async (id, { por }) => {
  try {
    await cambiarEstado(id, 'cancelled', {
      rol: 'admin',
      revisar: (o) => { if (['cancelled', 'delivered'].includes(o.status)) throw new CambioInvalido(409, 'El pedido ya había terminado'); },
      antes: async (client, o) => {
        await client.query("UPDATE orders SET payment_status = 'refunded' WHERE id = $1", [id]);
        await guardarEvento(client, id, 'reembolso', { estado: 'refunded' });
        o.pagado = false; // ya está devuelto: no hay que pedir otro reembolso
        o.payment_status = 'refunded';
      },
      por,
      motivo: 'Un administrador devolvió el pago'
    });
  } catch (error) {
    if (!(error instanceof CambioInvalido) || error.codigo !== 409) throw error;
    const { rowCount } = await pool.query("UPDATE orders SET payment_status = 'refunded' WHERE id = $1 AND status = 'cancelled'", [id]);
    if (rowCount === 0) return 'entregado';
  }
  return 'aplicado';
};

module.exports = {
  NO_DISPONIBLE, HORA_PASADA, SIN_HORARIO,
  esAnterior, esEfectivo, puedeCambiar, destinoAlPagar, cambiarEstado, cambiarSiSigue, CambioInvalido, responderError,
  datosDePago, aprobarPago, registrarPago, registrarReembolso
};
