// Error con un mensaje pensado para el usuario. Cualquier otro error se responde como 500 genérico.
class ErrorApi extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

const responderError = (res, error, contexto, mensaje) => {
  if (error instanceof ErrorApi) {
    return res.status(error.estado).json({ success: false, error: error.message });
  }
  console.error(`${contexto}:`, error.message);
  res.status(500).json({ error: mensaje });
};

module.exports = { ErrorApi, responderError };
