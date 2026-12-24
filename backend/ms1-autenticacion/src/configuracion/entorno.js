// Carga el .env y detiene el servicio si falta algo o si el secreto es inseguro.
// No hay valores de respaldo a proposito: un secreto escrito aqui seria publico.
require('dotenv').config();
// Los días y las horas son los de Ecuador, sea cual sea la zona de la computadora
process.env.TZ = 'America/Guayaquil';
const crypto = require('crypto');

const OBLIGATORIAS = ['JWT_SECRET', 'INTERNAL_API_SECRET', 'DATABASE_URL'];
// Huella SHA-256 de los secretos que estuvieron en el repositorio: siguen en su historial.
const PUBLICADOS = [
  '9616d29ed4f297c20cb01b6a038fe574d87d776b5f6302b587bf0bce58a55e6f',
  '048af2438891a89a3536ac09cc96ccbd34a1714e88cf8fdb63e6186dcc3ff89d',
];
const huella = crypto.createHash('sha256').update(process.env.JWT_SECRET || '').digest('hex');

const faltan = OBLIGATORIAS.filter((nombre) => !process.env[nombre]);
if (faltan.length > 0) {
  console.error(`Falta configurar en el .env: ${faltan.join(', ')}. Mira .env.example.`);
  process.exit(1);
}

if (process.env.INTERNAL_API_SECRET.length < 32 || process.env.INTERNAL_API_SECRET === process.env.JWT_SECRET) {
  console.error('INTERNAL_API_SECRET debe ser largo, aleatorio y distinto de JWT_SECRET. El mismo en los servicios.');
  process.exit(1);
}

if (PUBLICADOS.includes(huella) || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET no es seguro: usa uno aleatorio, el mismo en todos los servicios.');
  console.error('Para crearlo: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  process.exit(1);
}
