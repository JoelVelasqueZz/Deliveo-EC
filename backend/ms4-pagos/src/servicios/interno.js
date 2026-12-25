// Cómo se hablan los servicios entre sí. Es el mismo archivo en los cuatro que tienen base.
// Cada uno guarda sus datos y pide los ajenos por las rutas /interno, que el gateway no publica
// y que exigen INTERNAL_API_SECRET.
const crypto = require('crypto');

const URLS = {
  auth: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  menu: process.env.MENU_SERVICE_URL || 'http://localhost:3002',
  orders: process.env.ORDER_SERVICE_URL || 'http://localhost:3003',
  payments: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3004'
};

/** El otro servicio está apagado, tarda demasiado o ha fallado. */
class ServicioNoDisponible extends Error {}
/** El otro servicio respondió que no (4xx). */
class RespuestaInterna extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}

const pedir = async (servicio, ruta, { metodo = 'GET', cuerpo, espera = 5000 } = {}) => {
  let respuesta;
  let datos;
  try {
    respuesta = await fetch(`${URLS[servicio]}/interno${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', 'x-clave-interna': process.env.INTERNAL_API_SECRET },
      body: cuerpo && JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(espera)
    });
    datos = await respuesta.json();
  } catch (error) {
    throw new ServicioNoDisponible(`${servicio} no responde (${error.cause?.code || error.name})`);
  }
  if (respuesta.ok) return datos;
  // Un 401 aquí significa que los servicios no comparten la misma clave: no es culpa de quien pide
  if (respuesta.status >= 500 || respuesta.status === 401) {
    throw new ServicioNoDisponible(`${servicio} respondió ${respuesta.status} en ${ruta.replace(/[0-9a-f-]{36}/gi, ':id')}`);
  }
  throw new RespuestaInterna(respuesta.status, datos.error);
};

const huella = (texto) => crypto.createHash('sha256').update(texto).digest();

const exigirClaveInterna = (req, res, next) => {
  const recibida = req.headers['x-clave-interna'];
  if (typeof recibida !== 'string' || !crypto.timingSafeEqual(huella(recibida), huella(process.env.INTERNAL_API_SECRET))) {
    return res.status(401).json({ error: 'No autorizado' });
  }
  next();
};

const responderFallo = (res, error, mensaje) => {
  console.error(`${mensaje}:`, error.message);
  if (error instanceof ServicioNoDisponible) {
    return res.status(503).json({ error: 'El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos' });
  }
  return res.status(500).json({ error: mensaje });
};

/** Envuelve una ruta interna para que cualquier error llegue como respuesta. */
const ruta = (accion) => async (req, res) => {
  try {
    res.json(await accion(req) ?? {});
  } catch (error) {
    if (error.codigo) return res.status(error.codigo).json({ error: error.message });
    responderFallo(res, error, `Error en ${req.method} ${req.baseUrl}${req.route.path}`);
  }
};

/** Para responder con un 4xx desde una ruta interna. */
const rechazar = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esUuid = (valor) => typeof valor === 'string' && UUID.test(valor);

/** Un identificador con otra forma no existe: se responde 404 aquí, antes de que PostgreSQL falle al leerlo. */
const exigirUuid = (router, ...parametros) => parametros.forEach((parametro) => {
  router.param(parametro, (req, res, next, valor) => (esUuid(valor) ? next() : res.status(404).json({ error: 'No encontrado' })));
});

/** El número de una página o un límite que llega en la dirección: siempre un entero dentro de lo posible. */
const enteroEntre = (valor, minimo, maximo, siNoHay) => {
  const n = Number.parseInt(valor, 10);
  return Math.min(maximo, Math.max(minimo, Number.isNaN(n) ? siNoHay : n));
};
const paginaDe = (req) => enteroEntre(req.query.page, 1, 100000, 1);

module.exports = { pedir, exigirClaveInterna, responderFallo, ruta, rechazar, esUuid, exigirUuid, enteroEntre, paginaDe, ServicioNoDisponible, RespuestaInterna };
