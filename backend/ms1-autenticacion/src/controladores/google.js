const crypto = require('crypto');
const pool = require('../configuracion/base-de-datos');
const dosPasos = require('../servicios/dos-pasos');
const { abrirSesion } = require('../servicios/sesiones');
const { ErrorApi, responderError } = require('../servicios/error-api');

// Google devuelve el navegador al frontend con un código que sirve una vez y dura un minuto.
// Los tokens de la sesión nunca van en la URL, donde quedarían en el historial.
const DURACION = 60 * 1000;
const codigos = new Map();
setInterval(() => codigos.forEach((c, codigo) => { if (c.vence <= Date.now()) codigos.delete(codigo); }), DURACION).unref();

// GET /api/auth/google/callback (después de passport)
const callback = (req, res) => {
  const codigo = crypto.randomBytes(32).toString('hex');
  codigos.set(codigo, { userId: req.user.id, vence: Date.now() + DURACION });
  // Va tras "#": el navegador no envía esa parte a ningún servidor.
  res.redirect(`${process.env.FRONTEND_URL}/auth/google/success#code=${codigo}`);
};

// POST /api/auth/google/exchange  Body: { code }
const exchange = async (req, res) => {
  try {
    const { code } = req.body;
    const guardado = typeof code === 'string' ? codigos.get(code) : null;
    codigos.delete(code);
    if (!guardado || guardado.vence <= Date.now()) {
      throw new ErrorApi(400, 'El inicio de sesión con Google venció. Intenta de nuevo.');
    }

    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1 AND is_active = true', [guardado.userId]);
    if (rows.length === 0) throw new ErrorApi(400, 'No se pudo iniciar sesión con Google.');

    if (dosPasos.tieneDosPasos(rows[0])) {
      return res.json(await dosPasos.iniciar(rows[0]));
    }
    res.json(await abrirSesion(rows[0], req));
  } catch (error) {
    responderError(res, error, 'Error al canjear el código de Google', 'Error al iniciar sesión con Google');
  }
};

module.exports = { callback, exchange };
