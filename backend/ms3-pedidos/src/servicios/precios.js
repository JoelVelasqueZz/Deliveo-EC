// Único lugar donde están el IVA y el envío. El frontend los pide en GET /api/orders/pricing.
const IVA = 0.15;
const ENVIO = 2.50;
const centavos = (valor) => Math.round((valor + Number.EPSILON) * 100) / 100;

const calcularTotales = (subtotal, descuento = 0, envioGratis = false) => {
  const base = centavos(subtotal - descuento);
  const envio = envioGratis ? 0 : ENVIO;
  const iva = centavos(base * IVA); // el IVA se calcula después del descuento
  return { envio, iva, total: centavos(base + envio + iva) };
};

module.exports = { IVA, ENVIO, centavos, calcularTotales };
