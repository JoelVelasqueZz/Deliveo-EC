// Se carga solo en las pruebas (node -r): hace que la libreria de Google hable
// con el servidor falso de entorno.js. El codigo de la aplicacion no lo conoce.
const lib = require('passport-google-oauth20');
const Real = lib.Strategy;
const base = process.env.PRUEBAS_GOOGLE;
lib.Strategy = class extends Real {
  constructor(opciones, verificar) {
    super({ ...opciones, authorizationURL: `${base}/auth`, tokenURL: `${base}/token`, userProfileURL: `${base}/userinfo` }, verificar);
  }
};
