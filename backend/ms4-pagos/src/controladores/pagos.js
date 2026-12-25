const pool = require('../configuracion/base-de-datos');
const crypto = require('crypto');
const { guardarEvento, enviarPendientes } = require('../servicios/eventos');
const { pedir, responderFallo, RespuestaInterna } = require('../servicios/interno');

// El cobro con tarjeta es simulado: siempre se aprueba, salvo con la tarjeta de prueba 4000 0000 0000 0002.
const TARJETA_RECHAZADA = '0002';

// Últimos cuatro dígitos: los de una tarjeta guardada del propio usuario o los que envía el formulario.
const leerTarjeta = async (userId, { card_id: cardId, last_four: lastFour }) => {
  if (cardId) {
    const { rows: [card] } = await pool.query(
      `SELECT last_four_digits, make_date(expiry_year, expiry_month, 1) + INTERVAL '1 month' <= CURRENT_DATE AS vencida
       FROM saved_cards WHERE id::text = $1 AND user_id = $2`,
      [String(cardId), userId]
    );
    if (!card) return { error: 'La tarjeta guardada no existe' };
    if (card.vencida) return { error: 'La tarjeta guardada está vencida' };
    return { digitos: card.last_four_digits };
  }
  if (typeof lastFour !== 'string' || !/^\d{4}$/.test(lastFour)) return { error: 'Faltan los datos de la tarjeta' };
  return { digitos: lastFour };
};

// ============================================
// PROCESAR PAGO
// ============================================
const YA_PAGADA = 'Esta orden ya ha sido pagada';

// El cobro y el aviso a pedidos se guardan juntos: si pedidos no responde, el aviso saldrá después.
const guardarCobro = async (order, metodo, estado, transaccion, motivo, propina = null) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [payment] } = await client.query(
      `INSERT INTO payments
       (order_id, user_id, restaurant_id, amount, status, payment_method, transaction_id, payment_data, error_message, kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7, '{}', $8, $9)
       RETURNING *`,
      [order.id, order.user_id, order.restaurant_id, propina ?? order.total, estado, metodo, transaccion, motivo, propina === null ? 'order' : 'tip']
    );
    if (estado === 'completed') {
      const datos = { payment_id: payment.id };
      await guardarEvento(client, order.id, ...(propina === null ? ['cobro_aprobado', datos] : ['propina_cobrada', { ...datos, amount: propina }]));
    }
    await client.query('COMMIT');
    return payment;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

/** El pedido, con lo que pedidos diga de él en esa ruta. Si no existe, devuelve un objeto vacío. */
const buscarPedido = async (id, ruta = '') => {
  try {
    return await pedir('orders', `/pedidos/${encodeURIComponent(id)}${ruta}`);
  } catch (error) {
    if (!(error instanceof RespuestaInterna)) throw error;
    return {};
  }
};

const processPayment = async (req, res) => {
  try {
    const userId = req.user.userId;
    // payment_data no se guarda: podría traer el número completo de una tarjeta
    const { order_id, payment_method } = req.body;

    // Validaciones
    if (!order_id || !payment_method) {
      return res.status(400).json({ 
        error: 'Order ID y método de pago son obligatorios' 
      });
    }

    // Las transferencias no pasan por aquí: las confirma un administrador con el comprobante
    if (!['cash', 'card'].includes(payment_method)) {
      return res.status(400).json({ error: 'Método de pago inválido' });
    }

    // 1. Verificar que la orden existe y pertenece al usuario. Con tarjeta, también que el restaurante la pueda atender
    const { pedido: order, motivo: impedimento } = await buscarPedido(order_id, payment_method === 'card' ? '/cobrable' : '');
    if (order?.user_id !== userId) return res.status(404).json({ error: 'Orden no encontrada' });

    if (['cancelled', 'delivered'].includes(order.status)) {
      return res.status(400).json({ error: 'Este pedido ya no se puede pagar' });
    }

    if (order.payment_method !== payment_method) {
      return res.status(400).json({ error: 'El pedido se hizo con otro método de pago' });
    }

    // 2. Verificar que la orden no haya sido pagada ya.
    // Si dos pagos llegan a la vez, el segundo choca al guardarse: solo puede haber un cobro completado por pedido.
    const existingPayment = await pool.query(
      "SELECT 1 FROM payments WHERE order_id = $1 AND kind = 'order' AND status = 'completed'", [order.id]
    );

    if (existingPayment.rows.length > 0 || order.payment_status !== 'pending') {
      return res.status(400).json({ error: YA_PAGADA });
    }
    if (impedimento) return res.status(400).json({ error: `No se cobró nada. ${impedimento}` });

    // 3. Simular procesamiento de pago según el método
    let paymentStatus = 'pending';
    let transactionId = null;
    let errorMessage = null;

    if (payment_method === 'cash') {
      // Pago en efectivo - se marca como pendiente hasta la entrega
      transactionId = `CASH-${crypto.randomUUID()}`;
    } else {
      // En producción, aquí se integraría la pasarela de pago
      const tarjeta = await leerTarjeta(userId, req.body);
      if (tarjeta.error) return res.status(400).json({ error: tarjeta.error });
      if (tarjeta.digitos === TARJETA_RECHAZADA) {
        paymentStatus = 'failed';
        errorMessage = 'La tarjeta fue rechazada. Prueba con otra';
      } else {
        paymentStatus = 'completed';
        transactionId = `TXN-${crypto.randomUUID()}`;
      }
    }

    // 4. Guardar el pago
    const payment = await guardarCobro(order, payment_method, paymentStatus, transactionId, errorMessage);

    // 5. Confirmar el pedido
    if (paymentStatus === 'completed') {
      await enviarPendientes(order.id);
      const { rows: [actual] } = await pool.query('SELECT status FROM payments WHERE id = $1', [payment.id]);
      if (actual.status !== 'completed') {
        return res.status(400).json({ error: 'El pedido se canceló mientras se procesaba el pago. Te devolvimos el dinero' });
      }
    }

    // 6. Enviar respuesta
    if (paymentStatus === 'completed') {
      res.status(201).json({
        message: 'Pago procesado exitosamente',
        payment: {
          id: payment.id,
          order_id: payment.order_id,
          amount: parseFloat(payment.amount),
          status: payment.status,
          payment_method: payment.payment_method,
          transaction_id: payment.transaction_id,
          created_at: payment.created_at
        }
      });
    } else if (paymentStatus === 'pending') {
      res.status(201).json({
        message: 'Pago registrado, pendiente de confirmación',
        payment: {
          id: payment.id,
          order_id: payment.order_id,
          amount: parseFloat(payment.amount),
          status: payment.status,
          payment_method: payment.payment_method,
          created_at: payment.created_at
        }
      });
    } else {
      res.status(400).json({
        error: errorMessage,
        payment: {
          id: payment.id,
          status: payment.status,
          error_message: payment.error_message
        }
      });
    }

  } catch (error) {
    if (error.constraint === 'payments_un_cobro_por_pedido') return res.status(400).json({ error: YA_PAGADA });
    responderFallo(res, error, 'Error al procesar pago');
  }
};

// ============================================
// PROPINA DESPUÉS DE LA ENTREGA
// ============================================
const MAX_PROPINA = 100;

const payTip = async (req, res) => {
  try {
    const { order_id: orderId, amount } = req.body;
    if (typeof amount !== 'number' || !(amount > 0 && amount <= MAX_PROPINA) || Math.round(amount * 100) / 100 !== amount) {
      return res.status(400).json({ error: `La propina debe estar entre $0.01 y $${MAX_PROPINA}` });
    }
    const { pedido: order, motivo } = await buscarPedido(orderId, '/propina');
    if (order?.user_id !== req.user.userId) return res.status(404).json({ error: 'Orden no encontrada' });
    if (motivo) return res.status(400).json({ error: motivo });

    const tarjeta = await leerTarjeta(req.user.userId, req.body);
    if (tarjeta.error) return res.status(400).json({ error: tarjeta.error });
    if (tarjeta.digitos === TARJETA_RECHAZADA) {
      const rechazo = 'La tarjeta fue rechazada. Prueba con otra';
      await guardarCobro(order, 'card', 'failed', null, rechazo, amount);
      return res.status(400).json({ error: rechazo });
    }
    await guardarCobro(order, 'card', 'completed', `TIP-${crypto.randomUUID()}`, null, amount);
    await enviarPendientes(order.id);
    res.status(201).json({ message: 'Gracias. La propina es para tu repartidor', amount });
  } catch (error) {
    if (error.constraint === 'payments_un_cobro_por_pedido') return res.status(400).json({ error: 'Ya dejaste una propina en este pedido' });
    responderFallo(res, error, 'Error al cobrar la propina');
  }
};

// ============================================
// OBTENER PAGO POR ORDER ID
// ============================================
const getPaymentByOrderId = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId = req.user.userId;

    const paymentResult = await pool.query(
      `SELECT id, order_id, amount, status, payment_method, 
              transaction_id, created_at, updated_at
       FROM payments
       WHERE order_id = $1 AND user_id = $2 AND kind = 'order'
       ORDER BY created_at DESC
       LIMIT 1`,
      [orderId, userId]
    );

    if (paymentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pago no encontrado' });
    }

    res.json({ payment: paymentResult.rows[0] });

  } catch (error) {
    responderFallo(res, error, 'Error al obtener pago');
  }
};

// ============================================
// OBTENER HISTORIAL DE PAGOS DEL USUARIO
// ============================================
const getUserPayments = async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `SELECT id, order_id, kind, amount, status, payment_method, transaction_id, created_at
       FROM payments
       WHERE user_id = $1 AND order_id IS NOT NULL
       ORDER BY created_at DESC`,
      [userId]
    );
    const { pedidos } = result.rows.length > 0
      ? await pedir('orders', '/pedidos/lote', { metodo: 'POST', cuerpo: { ids: result.rows.map((p) => p.order_id) } })
      : { pedidos: [] };
    const estados = new Map(pedidos.map((o) => [o.id, o.status]));

    res.json({
      payments: result.rows.map((p) => ({ ...p, order_status: estados.get(p.order_id) ?? null })),
      total: result.rows.length
    });

  } catch (error) {
    responderFallo(res, error, 'Error al obtener pagos');
  }
};

// ============================================
// REEMBOLSAR PAGO (Solo admin)
// ============================================
// También cancela el pedido: ms3-pedidos se entera por un evento.
const refundPayment = async (req, res) => {
  try {
    // Un pedido entregado ya repartió su dinero: ahí se compensa con un reclamo
    const { rows: [previo] } = await pool.query('SELECT order_id, kind FROM payments WHERE id::text = $1', [req.params.id]);
    if (previo?.kind === 'tip') return res.status(400).json({ error: 'Una propina no se reembolsa: ya es del repartidor' });
    if (previo && (await buscarPedido(previo.order_id)).pedido?.status === 'delivered') {
      return res.status(400).json({ error: 'El pedido ya se entregó y su pago no se puede reembolsar' });
    }
  } catch (error) {
    return responderFallo(res, error, 'Error al reembolsar pago');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [payment] } = await client.query(
      "UPDATE payments SET status = 'refunded' WHERE id = $1 AND status = 'completed' RETURNING *", [req.params.id]
    );
    if (payment) await guardarEvento(client, payment.order_id, 'pago_reembolsado', { por: req.user.userId });
    await client.query('COMMIT');

    if (!payment) {
      return res.status(400).json({ 
        error: 'Pago no encontrado o no puede ser reembolsado' 
      });
    }
    await enviarPendientes(payment.order_id);

    res.json({
      message: 'Reembolso procesado exitosamente',
      payment
    });

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    responderFallo(res, error, 'Error al reembolsar pago');
  } finally {
    client.release();
  }
};

// ============================================
// WEBHOOK PARA PASARELAS DE PAGO (Ejemplo)
// ============================================
const secretoCorrecto = (recibido) => {
  const esperado = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!esperado || typeof recibido !== 'string') return false;
  const huella = (texto) => crypto.createHash('sha256').update(texto).digest();
  return crypto.timingSafeEqual(huella(recibido), huella(esperado));
};

// Sin PAYMENT_WEBHOOK_SECRET el webhook está desactivado. Al integrar una pasarela real
// hay que cambiar esto por la firma que ella use.
const paymentWebhook = async (req, res) => {
  if (!secretoCorrecto(req.headers['x-webhook-secret'])) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  const client = await pool.connect();
  try {
    const { transaction_id, status } = req.body;

    if (typeof transaction_id !== 'string' || !['completed', 'failed'].includes(status)) {
      return res.status(400).json({ error: 'Datos inválidos' });
    }

    // Actualizar estado del pago
    await client.query('BEGIN');
    const { rows: [payment] } = await client.query(
      `UPDATE payments SET status = $1
       WHERE transaction_id = $2 AND status = 'pending'
       RETURNING id, order_id, payment_method`,
      [status, transaction_id]
    );

    // El pedido que se confirma es el de ese pago, no uno que venga en la petición
    const confirma = status === 'completed' && payment?.payment_method === 'card';
    if (confirma) await guardarEvento(client, payment.order_id, 'cobro_aprobado', { payment_id: payment.id });
    await client.query('COMMIT');
    if (confirma) await enviarPendientes(payment.order_id);

    res.json({ received: true });

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    responderFallo(res, error, 'Error al procesar webhook');
  } finally {
    client.release();
  }
};

module.exports = {
  processPayment,
  payTip,
  getPaymentByOrderId,
  getUserPayments,
  refundPayment,
  paymentWebhook
};