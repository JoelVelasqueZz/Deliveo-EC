const crypto = require('crypto');
const bcrypt = require('bcrypt');
const speakeasy = require('speakeasy');
const pool = require('../configuracion/base-de-datos');
const correo = require('./correos-cuenta');
const crearLimite = require('./limites');
const { ErrorApi } = require('./error-api');

// Un desafío nace cuando el primer paso (contraseña o Google) ya fue correcto. El navegador
// recibe solo un identificador al azar; el código nunca sale en una respuesta.
// Hay otro desafío para confirmar la identidad con la sesión ya abierta (al quitar o cambiar los
// dos pasos). El propósito los separa: ninguno sirve en lugar del otro.
// Vive en memoria: si ms1-autenticacion se reinicia, hay que volver a iniciar sesión.
const DURACION = 10 * 60 * 1000;
const MAX_FALLOS = 3;
const desafios = new Map();
const ultimoPasoTotp = new Map(); // evita usar dos veces el mismo código de la app

// Permisos para quitar o cambiar los dos pasos: los da confirmar() y sirven una sola vez.
const permisos = new Map();

// Aunque se abran muchos desafíos, los fallos y los envíos se cuentan por cuenta y propósito:
// así, quien tenga una sesión ajena no puede bloquear el inicio de sesión del dueño.
const fallosPorCuenta = crearLimite(10, 15);
const enviosPorCuenta = crearLimite(6, 15);
const clavesFallidas = crearLimite(5, 15);
const cuenta = (proposito, userId) => `${proposito}:${userId}`;

setInterval(() => [desafios, permisos].forEach((mapa) => mapa.forEach((d, id) => { if (d.vence <= Date.now()) mapa.delete(id); })), 60 * 1000).unref();

const huella = (texto) => crypto.createHash('sha256').update(texto).digest();
const tieneDosPasos = (user) => Boolean(user.two_factor_enabled && user.two_factor_method);

const enviarCodigoNuevo = async (desafio, user) => {
  const clave = cuenta(desafio.proposito, user.id);
  if (enviosPorCuenta.superado(clave)) {
    throw new ErrorApi(429, 'Pediste demasiados códigos. Espera unos minutos.');
  }
  enviosPorCuenta.sumar(clave);
  const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  try {
    await correo.enviarCodigo(user.email, user.name, codigo, desafio.proposito);
  } catch (error) {
    console.error('No se pudo enviar el código de verificación:', error.message);
    throw new ErrorApi(503, 'No se pudo enviar el código de verificación. Intenta más tarde.');
  }
  desafio.codigo = huella(codigo);
  desafio.vence = Date.now() + DURACION;
  desafio.fallos = 0;
};

const abrirDesafio = async (user, proposito) => {
  if (fallosPorCuenta.superado(cuenta(proposito, user.id))) {
    throw new ErrorApi(429, 'Demasiados códigos incorrectos. Espera 15 minutos.');
  }
  const desafio = { userId: user.id, proposito, metodo: user.two_factor_method, vence: Date.now() + DURACION, fallos: 0, codigo: null };
  if (desafio.metodo === 'email') await enviarCodigoNuevo(desafio, user);

  const challengeId = crypto.randomBytes(32).toString('hex');
  desafios.set(challengeId, desafio);
  return challengeId;
};

const iniciar = async (user) => ({
  requiresTwoFactor: true,
  challengeId: await abrirDesafio(user, 'entrar'),
  email: user.email,
  twoFactorMethod: user.two_factor_method,
  message: 'Se requiere verificación de dos factores'
});

const buscar = async (challengeId, metodo, proposito = 'entrar') => {
  const desafio = typeof challengeId === 'string' ? desafios.get(challengeId) : null;
  if (!desafio || desafio.vence <= Date.now() || desafio.metodo !== metodo || desafio.proposito !== proposito) {
    throw new ErrorApi(400, 'La verificación venció. Vuelve a iniciar sesión.');
  }
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1 AND is_active = true', [desafio.userId]);
  if (rows.length === 0) throw new ErrorApi(400, 'La verificación venció. Vuelve a iniciar sesión.');
  return { desafio, user: rows[0] };
};

const reenviar = async (challengeId) => {
  const { desafio, user } = await buscar(challengeId, 'email');
  await enviarCodigoNuevo(desafio, user);
};

const codigoCorrecto = (desafio, user, code) => {
  if (desafio.metodo === 'email') {
    return crypto.timingSafeEqual(huella(code), desafio.codigo);
  }
  const resultado = speakeasy.totp.verifyDelta({ secret: user.totp_secret || '', encoding: 'base32', token: code, window: 2 });
  if (!user.totp_secret || !resultado) return false;
  const paso = Math.floor(Date.now() / 30000) + resultado.delta;
  if (paso <= (ultimoPasoTotp.get(user.id) || 0)) return false;
  ultimoPasoTotp.set(user.id, paso);
  return true;
};

// Devuelve el usuario si el código es correcto. El desafío sirve una sola vez.
const verificar = async (challengeId, metodo, code, proposito = 'entrar') => {
  const { desafio, user } = await buscar(challengeId, metodo, proposito);
  const clave = cuenta(proposito, user.id);
  if (desafio.fallos >= MAX_FALLOS || fallosPorCuenta.superado(clave)) {
    throw new ErrorApi(400, metodo === 'email'
      ? 'Máximo de intentos alcanzado. Solicita un nuevo código.'
      : 'Máximo de intentos alcanzado. Vuelve a iniciar sesión.');
  }
  if (typeof code !== 'string' || !/^\d{6}$/.test(code) || !codigoCorrecto(desafio, user, code)) {
    desafio.fallos += 1;
    fallosPorCuenta.sumar(clave);
    throw new ErrorApi(400, 'Código inválido o expirado');
  }
  // delete() devuelve false si otra petición simultánea ya lo consumió.
  if (!desafios.delete(challengeId)) throw new ErrorApi(400, 'Código inválido o expirado');
  fallosPorCuenta.limpiar(clave);
  return user;
};

// ---------- Confirmar la identidad para quitar o cambiar los dos pasos ----------

// Quien tiene contraseña la escribe. El código es para las cuentas de Google que no tienen (false)
// o, si son antiguas, de las que no se sabe (null).
const puedeUsarCodigo = (user) => Boolean(user.google_id && user.has_password !== true);

// Acaba de escribirla bien: queda claro que la conoce
const recordarContrasena = async (user) => {
  if (user.has_password !== true) await pool.query('UPDATE users SET has_password = true WHERE id = $1', [user.id]);
};

const leerCuenta = async (userId) => {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1 AND is_active = true', [userId]);
  if (rows.length === 0) throw new ErrorApi(404, 'Usuario no encontrado');
  return rows[0];
};

const pedirCodigoDeConfirmacion = async (userId) => {
  const user = await leerCuenta(userId);
  if (!tieneDosPasos(user) || !puedeUsarCodigo(user)) {
    throw new ErrorApi(400, 'Confirma tu identidad con la contraseña');
  }
  return { challengeId: await abrirDesafio(user, 'confirmar'), method: user.two_factor_method };
};

const comprobarClave = async (user, password) => {
  if (typeof password !== 'string' || !password) throw new ErrorApi(400, 'Escribe tu contraseña');
  if (clavesFallidas.superado(user.id)) {
    throw new ErrorApi(429, 'Demasiados intentos. Espera 15 minutos y vuelve a probar.');
  }
  // Se cuenta antes de comparar, para que muchas peticiones a la vez no pasen el límite.
  clavesFallidas.sumar(user.id);
  if (!(await bcrypt.compare(password, user.password_hash))) throw new ErrorApi(400, 'Contraseña incorrecta');
  clavesFallidas.limpiar(user.id);
  await recordarContrasena(user);
};

// Recibe { password } o { challengeId, code } y devuelve un permiso de un solo uso.
const confirmar = async (userId, { password, challengeId, code }) => {
  const user = await leerCuenta(userId);
  if (challengeId !== undefined) {
    if (desafios.get(challengeId)?.userId !== user.id) {
      throw new ErrorApi(400, 'La verificación venció. Pide otro código.');
    }
    await verificar(challengeId, user.two_factor_method, code, 'confirmar');
  } else {
    await comprobarClave(user, password);
  }
  const permiso = crypto.randomBytes(32).toString('hex');
  permisos.set(permiso, { userId: user.id, vence: Date.now() + DURACION });
  return permiso;
};

// Se llama justo antes de cambiar los dos pasos. Si están activos, gasta el permiso o falla.
const exigirPermiso = async (userId, permiso) => {
  if (!tieneDosPasos(await leerCuenta(userId))) return;
  const dato = typeof permiso === 'string' ? permisos.get(permiso) : null;
  if (!dato || dato.userId !== userId || dato.vence <= Date.now() || !permisos.delete(permiso)) {
    throw new ErrorApi(403, 'Confirma tu identidad para cambiar la verificación en dos pasos');
  }
};

module.exports = {
  tieneDosPasos, iniciar, reenviar, verificar,
  puedeUsarCodigo, recordarContrasena, pedirCodigoDeConfirmacion, confirmar, exigirPermiso
};
