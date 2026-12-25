const crypto = require('crypto');
const pool = require('../configuracion/base-de-datos');
const dosPasos = require('../servicios/dos-pasos');
const { abrirSesion } = require('../servicios/sesiones');
const { ErrorApi, responderError } = require('../servicios/error-api');
const { cumpleReto, vueltaConCodigo } = require('../servicios/apps');

// Google devuelve el navegador a la web, o a la app que empezó, con un código que sirve una vez y dura un minuto.
const DURACION = 60 * 1000;
const codigos = new Map();
setInterval(() => codigos.forEach((c, codigo) => { if (c.vence <= Date.now()) codigos.delete(codigo); }), DURACION).unref();

// GET /api/auth/google/callback (después de passport)
const callback = (req, res) => {
  const codigo = crypto.randomBytes(32).toString('hex');
  codigos.set(codigo, { userId: req.user.id, vence: Date.now() + DURACION, reto: req.deApp?.reto });
  res.redirect(vueltaConCodigo(req.deApp, codigo));
};

// POST /api/auth/google/exchange  Body: { code }, y { verificador } si el código lo pidió una app
const exchange = async (req, res) => {
  try {
    const { code, verificador } = req.body;
    const guardado = typeof code === 'string' ? codigos.get(code) : null;
    codigos.delete(code);
    if (!guardado || guardado.vence <= Date.now() || (guardado.reto && !cumpleReto(guardado.reto, verificador))) {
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
