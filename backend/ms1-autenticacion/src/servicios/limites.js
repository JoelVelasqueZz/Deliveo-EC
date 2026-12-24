// Contador de intentos en memoria. Sirve mientras haya un solo proceso de ms1-autenticacion.
const crearLimite = (maximo, minutos) => {
  const registros = new Map();
  const ventana = minutos * 60 * 1000;

  const vigente = (clave) => {
    const registro = registros.get(clave);
    if (registro && registro.vence <= Date.now()) {
      registros.delete(clave);
      return null;
    }
    return registro;
  };

  setInterval(() => registros.forEach((_, clave) => vigente(clave)), ventana).unref();

  return {
    superado: (clave) => (vigente(clave)?.cuenta || 0) >= maximo,
    sumar: (clave) => {
      const registro = vigente(clave) || { cuenta: 0, vence: Date.now() + ventana };
      registro.cuenta += 1;
      registros.set(clave, registro);
    },
    limpiar: (clave) => registros.delete(clave)
  };
};

module.exports = crearLimite;
