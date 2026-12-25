// La conexión en vivo: una respuesta que no se cierra (text/event-stream) y por la que se envía qué pedido cambió.
// El token va en la cabecera Authorization, como en todo lo demás, y nunca en la URL. Se vuelve a comprobar la
// cuenta cada minuto y la conexión se cierra cuando vence el token: la app lo renueva y se conecta otra vez.
const { Client } = require('pg');
const jwt = require('jsonwebtoken');
const pool = require('../configuracion/base-de-datos');
const { pedir, RespuestaInterna } = require('../servicios/interno');

const REVISAR_CUENTA = (Number(process.env.LIVE_RECHECK_SECONDS) || 60) * 1000;
const LATIDO = 25 * 1000; // para que ningún intermediario la cierre por inactiva
const POR_CUENTA = 5;
const PERDIDOS = 200;
const conexiones = new Set();

/** Lo que se envía de un evento a esta persona, o null si no es asunto suyo. */
const paraQuien = (evento, { userId, role, restaurantId }) => {
  // Una notificación es solo de su dueño: tampoco la ve un administrador
  if (evento.type === 'notice') return evento.user_id === userId ? { type: 'notice', order_id: evento.order_id } : null;
  const suyo = evento.user_id === userId || (role === 'delivery' && evento.courier_id === userId)
    || (role === 'restaurant' && evento.restaurant_id === restaurantId) || role === 'admin';
  if (suyo) return { type: evento.type, order_id: evento.order_id };
  return role === 'delivery' && evento.for_couriers ? { type: 'available' } : null;
};

const enviar = (conexion, evento) => {
  const datos = paraQuien(evento, conexion.user);
  if (datos) conexion.res.write(`id: ${evento.id}\ndata: ${JSON.stringify(datos)}\n\n`);
};

const sigueIgual = async ({ userId, role, restaurantId }) => {
  try {
    const { usuario } = await pedir('auth', `/usuarios/${userId}`);
    return usuario.is_active && usuario.role === role && usuario.restaurant_id === restaurantId;
  } catch (error) {
    return !(error instanceof RespuestaInterna); // si ms1 no responde, se vuelve a preguntar en un minuto
  }
};

const conectar = async (req, res) => {
  const { exp } = jwt.decode(req.headers.authorization.split(' ')[1]);
  const conexion = { res, user: req.user };
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\n');

  const temporizadores = [
    setInterval(() => res.write(': sigo aquí\n\n'), LATIDO),
    setInterval(async () => { if (!await sigueIgual(req.user)) res.end(); }, REVISAR_CUENTA),
    setTimeout(() => res.end(), Math.max(0, exp * 1000 - Date.now()))
  ];
  res.on('close', () => {
    temporizadores.forEach(clearTimeout);
    conexiones.delete(conexion);
  });
  // Una cuenta con muchas pestañas conserva las más nuevas
  const suyas = [...conexiones].filter((c) => c.user.userId === req.user.userId);
  suyas.slice(0, Math.max(0, suyas.length - POR_CUENTA + 1)).forEach((c) => c.res.end());
  conexiones.add(conexion);

  // Lo que pasó mientras estuvo desconectada
  const ultimo = req.headers['last-event-id'];
  if (/^\d{1,18}$/.test(ultimo ?? '')) {
    const { rows } = await pool.query('SELECT * FROM order_events WHERE id > $1 ORDER BY id LIMIT $2', [ultimo, PERDIDOS]).catch(() => ({ rows: [] }));
    rows.forEach((evento) => enviar(conexion, evento));
  }
};

/** Escucha los avisos de PostgreSQL (el trigger de order_events) con una conexión propia. */
const escucharEventos = async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  let cerrado = false;
  const reintentar = (error) => {
    if (cerrado) return;
    cerrado = true;
    console.error('Se perdió la escucha de eventos en vivo:', error?.message);
    client.end().catch(() => {});
    // Pudo perderse algún aviso: al reconectarse, cada pantalla pide de nuevo lo que tiene delante
    conexiones.forEach((c) => c.res.end());
    setTimeout(escucharEventos, 3000);
  };
  client.on('error', reintentar);
  client.on('end', reintentar);
  client.on('notification', ({ payload }) => { const evento = JSON.parse(payload); conexiones.forEach((c) => enviar(c, evento)); });
  try {
    await client.connect();
    await client.query('LISTEN order_events');
  } catch (error) {
    reintentar(error);
  }
};

module.exports = { conectar, escucharEventos };
