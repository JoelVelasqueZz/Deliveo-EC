// Cambios que el otro servicio (pedidos o pagos) tiene que conocer. Se guardan en pending_events dentro
// de la misma transacción que el cambio, se envían al momento y, si el otro no responde, se reintentan.
// Así ninguno de los dos se queda con medio cambio. Es el mismo archivo en pedidos y en pagos.
const pool = require('../configuracion/base-de-datos');
const { pedir } = require('./interno');

const CADA = 5 * 1000;
let destino;
let alRecibir;

const guardarEvento = (client, orderId, tipo, datos = {}) => client.query(
  'INSERT INTO pending_events (order_id, type, payload) VALUES ($1, $2, $3)',
  [orderId, tipo, JSON.stringify(datos)]
);

/**
 * Envía los eventos pendientes de un pedido, en orden, y se detiene en el primero que falle.
 * Nunca lanza errores: lo que no salga ahora saldrá después.
 */
const enviarPendientes = async (orderId) => {
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    // Un solo envío a la vez por pedido: si no, dos eventos podrían llegar cambiados de orden
    const { rows: [{ libre }] } = await client.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS libre', [String(orderId)]);
    const { rows } = libre
      ? await client.query('SELECT * FROM pending_events WHERE order_id = $1 AND delivered_at IS NULL ORDER BY id', [orderId])
      : { rows: [] };
    for (const evento of rows) {
      try {
        const respuesta = await pedir(destino, '/eventos', {
          metodo: 'POST', cuerpo: { order_id: evento.order_id, tipo: evento.type, datos: evento.payload }
        });
        if (alRecibir) await alRecibir(client, evento, respuesta);
        await client.query('UPDATE pending_events SET attempts = attempts + 1, last_error = NULL, delivered_at = NOW() WHERE id = $1', [evento.id]);
      } catch (error) {
        await client.query('UPDATE pending_events SET attempts = attempts + 1, last_error = $2 WHERE id = $1', [evento.id, error.message]);
        if (evento.attempts % 100 === 0) console.error(`Evento ${evento.type} pendiente de enviar a ${destino}:`, error.message);
        break;
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('Error al enviar eventos pendientes:', error.message);
  } finally {
    client?.release();
  }
};

/**
 * @param servicio  a quién se envían
 * @param respuesta opcional: qué hacer con lo que conteste, en la misma transacción que lo da por enviado
 */
const iniciarEventos = (servicio, respuesta) => {
  destino = servicio;
  alRecibir = respuesta;
  const reintentar = async () => {
    try {
      const { rows } = await pool.query('SELECT order_id FROM pending_events WHERE delivered_at IS NULL GROUP BY order_id ORDER BY MIN(id)');
      for (const { order_id } of rows) await enviarPendientes(order_id);
    } catch (error) {
      console.error('Error al revisar los eventos pendientes:', error.message);
    }
    setTimeout(reintentar, CADA);
  };
  reintentar();
};

module.exports = { guardarEvento, enviarPendientes, iniciarEventos };
