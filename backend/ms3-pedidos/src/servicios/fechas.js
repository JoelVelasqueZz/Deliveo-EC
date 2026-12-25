const { rechazar } = require('./interno');

// PostgreSQL no conoce el año cero
const esFecha = (valor) => typeof valor === 'string' && /^[12]\d{3}-\d{2}-\d{2}$/.test(valor) && !isNaN(Date.parse(valor))
  && new Date(valor).toISOString().startsWith(valor);

/** Las fechas de un reporte, o un 400 que dice qué falta. */
const revisarRango = ({ startDate, endDate }) => {
  if (!startDate || !endDate) throw rechazar(400, 'Se requieren fechas de inicio y fin');
  if (!esFecha(startDate) || !esFecha(endDate)) throw rechazar(400, 'Las fechas no son válidas');
  if (startDate > endDate) throw rechazar(400, 'La fecha de inicio no puede ser posterior a la de fin');
  return { startDate, endDate };
};

module.exports = { esFecha, revisarRango };
