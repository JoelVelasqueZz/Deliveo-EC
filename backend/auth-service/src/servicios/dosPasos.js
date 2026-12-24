const crypto = require('crypto');
const speakeasy = require('speakeasy');
const pool = require('../config/database');
const correo = require('./correo');
const crearLimite = require('./limites');
const { ErrorApi } = require('./errorApi');

// Un desafío nace cuando el primer paso (contraseña o Google) ya fue correcto. El navegador
// recibe solo un identificador al azar; el código nunca sale en una respuesta.
// Vive en memoria: si auth-service se reinicia, hay que volver a iniciar sesión.
const DURACION = 10 * 60 * 1000;
const MAX_FALLOS = 3;
const desafios = new Map();
const ultimoPasoTotp = new Map(); // evita usar dos veces el mismo código de la app

// Aunque se abran muchos desafíos, los fallos y los envíos se cuentan por cuenta.
const fallosPorCuenta = crearLimite(10, 15);
const enviosPorCuenta = crearLimite(6, 15);

setInterval(() => desafios.forEach((d, id) => { if (d.vence <= Date.now()) desafios.delete(id); }), 60 * 1000).unref();

const huella = (texto) => crypto.createHash('sha256').update(texto).digest();
const tieneDosPasos = (user) => Boolean(user.two_factor_enabled && user.two_factor_method);

const enviarCodigoNuevo = async (desafio, user) => {
  if (enviosPorCuenta.superado(user.id)) {
    throw new ErrorApi(429, 'Pediste demasiados códigos. Espera unos minutos.');
  }
  enviosPorCuenta.sumar(user.id);
  const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  try {
    await correo.enviarCodigo(user.email, user.name, codigo);
  } catch (error) {
    console.error('No se pudo enviar el código de verificación:', error.message);
    throw new ErrorApi(503, 'No se pudo enviar el código de verificación. Intenta más tarde.');
  }
  desafio.codigo = huella(codigo);
  desafio.vence = Date.now() + DURACION;
  desafio.fallos = 0;
};

const iniciar = async (user) => {
  if (fallosPorCuenta.superado(user.id)) {
    throw new ErrorApi(429, 'Demasiados códigos incorrectos. Espera 15 minutos.');
  }
  const desafio = { userId: user.id, metodo: user.two_factor_method, vence: Date.now() + DURACION, fallos: 0, codigo: null };
  if (desafio.metodo === 'email') await enviarCodigoNuevo(desafio, user);

  const challengeId = crypto.randomBytes(32).toString('hex');
  desafios.set(challengeId, desafio);
  return {
    requiresTwoFactor: true,
    challengeId,
    email: user.email,
    twoFactorMethod: desafio.metodo,
    message: 'Se requiere verificación de dos factores'
  };
};

const buscar = async (challengeId, metodo) => {
  const desafio = typeof challengeId === 'string' ? desafios.get(challengeId) : null;
  if (!desafio || desafio.vence <= Date.now() || desafio.metodo !== metodo) {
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
const verificar = async (challengeId, metodo, code) => {
  const { desafio, user } = await buscar(challengeId, metodo);
  if (desafio.fallos >= MAX_FALLOS || fallosPorCuenta.superado(user.id)) {
    throw new ErrorApi(400, metodo === 'email'
      ? 'Máximo de intentos alcanzado. Solicita un nuevo código.'
      : 'Máximo de intentos alcanzado. Vuelve a iniciar sesión.');
  }
  if (typeof code !== 'string' || !/^\d{6}$/.test(code) || !codigoCorrecto(desafio, user, code)) {
    desafio.fallos += 1;
    fallosPorCuenta.sumar(user.id);
    throw new ErrorApi(400, 'Código inválido o expirado');
  }
  // delete() devuelve false si otra petición simultánea ya lo consumió.
  if (!desafios.delete(challengeId)) throw new ErrorApi(400, 'Código inválido o expirado');
  fallosPorCuenta.limpiar(user.id);
  return user;
};

module.exports = { tieneDosPasos, iniciar, reenviar, verificar };
