// Carga el .env y detiene el servicio si falta algo o si el secreto es inseguro.
// No hay valores de respaldo a proposito: un secreto escrito aqui seria publico.
require('dotenv').config();

const OBLIGATORIAS = ['JWT_SECRET', 'DATABASE_URL'];
// Secretos que estuvieron en el repositorio: cualquiera puede leerlos en GitHub.
const PUBLICADOS = ['clave-eliminada-del-historial', 'clave-eliminada-del-historial'];

const faltan = OBLIGATORIAS.filter((nombre) => !process.env[nombre]);
if (faltan.length > 0) {
  console.error(`Falta configurar en el .env: ${faltan.join(', ')}. Mira .env.example.`);
  process.exit(1);
}

if (PUBLICADOS.includes(process.env.JWT_SECRET) || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET no es seguro: usa uno aleatorio, el mismo en todos los servicios.');
  console.error('Para crearlo: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  process.exit(1);
}
