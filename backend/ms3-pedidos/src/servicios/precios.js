// Único lugar donde se calcula lo que paga el cliente y lo que recibe cada quien.
// La base comprueba al guardar que las dos sumas cuadren (orders_total_cuadra y orders_reparto_cuadra).
// 13,70 al 15 % son 2,055, que en binario queda en 205,4999999999: sin toFixed ese medio centavo bajaría en vez de subir
const centavos = (valor) => Math.round(Number((valor * 100).toFixed(6))) / 100;

const SIN_CUPON = { descuento: 0, envioGratis: false, pagadoPor: null };

/**
 * @param restaurante tasas y envío del restaurante, como los da ms2-menu
 * @param cupon       { descuento, envioGratis, pagadoPor: 'platform' | 'restaurant' }
 */
const calcularCobro = ({ subtotal, restaurante, retiro = false, cupon = SIN_CUPON, propina = 0 }) => {
  const { descuento, envioGratis } = cupon;
  const envioCompleto = retiro ? 0 : restaurante.delivery_fee;
  const envio = envioGratis ? 0 : envioCompleto;
  const base = centavos(subtotal - descuento);
  const iva = centavos(base * restaurante.tax_rate); // después del descuento; el envío no lleva IVA
  const total = centavos(base + iva + envio + propina);

  // El cupón lo paga quien lo ofrece: el del restaurante baja también la base de la comisión
  const loPagaElRestaurante = cupon.pagadoPor === 'restaurant';
  const comision = centavos((loPagaElRestaurante ? base : subtotal) * restaurante.commission_rate);
  const costoDelCupon = loPagaElRestaurante ? centavos(descuento + envioCompleto - envio) : 0;
  const paraRestaurante = centavos(subtotal - costoDelCupon + iva - comision);
  return {
    subtotal, descuento, iva, envio, propina, total, comision,
    paraRestaurante,
    paraRepartidor: envioCompleto, // sin contar la propina
    paraPlataforma: centavos(total - paraRestaurante - envioCompleto - propina)
  };
};

module.exports = { centavos, calcularCobro };
