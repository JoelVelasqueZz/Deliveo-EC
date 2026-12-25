const crypto = require('crypto');

// Las apps del celular que pueden entrar con Google, y la dirección que abre cada una. La lista es cerrada:
// aceptar otra entregaría los códigos de sesión a quien la pidiera.
const APPS = new Map([
  ['repartidor', 'ec.deliveo.repartidor://google'],
  ['cliente', 'ec.deliveo.cliente://google']
]);

// Otra app instalada puede declarar la misma dirección y recibir el código. Por eso la nuestra manda antes un reto,
// la huella de un secreto que solo ella tiene, y al canjear el código enseña el secreto (como PKCE).
const RETO = /^[A-Za-z0-9_-]{43}$/;
const huella = (verificador) => crypto.createHash('sha256').update(verificador).digest('base64url');

/** { app, reto } si lo pide una app conocida; null si es la web; false si no vale. */
const leerApp = ({ app, reto }) => {
  if (app === undefined) return null;
  return typeof app === 'string' && APPS.has(app) && typeof reto === 'string' && RETO.test(reto) ? { app, reto } : false;
};

const cumpleReto = (reto, verificador) => typeof verificador === 'string'
  && crypto.timingSafeEqual(Buffer.from(huella(verificador)), Buffer.from(reto));

/** A dónde vuelve el navegador cuando algo falla: a la app que empezó, o al inicio de sesión de la web. */
const vueltaConError = (deApp, error) => (deApp ? `${APPS.get(deApp.app)}?error=${error}` : `${process.env.FRONTEND_URL}/login?error=${error}`);
/** Los tokens de la sesión nunca van en la dirección. En la web el código va tras "#", que no se envía a ningún servidor. */
const vueltaConCodigo = (deApp, codigo) => (deApp ? `${APPS.get(deApp.app)}?code=${codigo}` : `${process.env.FRONTEND_URL}/auth/google/success#code=${codigo}`);

module.exports = { leerApp, cumpleReto, vueltaConError, vueltaConCodigo };
