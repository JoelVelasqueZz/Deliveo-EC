// Ejecuta un guion de base-de-datos/ dentro de Docker, con las conexiones que guardó preparar.js. Lo usan "demo" y "cuentas":
//   docker compose run --rm demo                                     docker compose run --rm cuentas crear-admin
//   docker compose run --rm demo --deshacer                          docker compose run --rm cuentas nombrar <correo> <rol>
const path = require('path');
const C = require('../base-de-datos/comun');

const PERMITIDOS = ['demo', 'reglas-demo', 'crear-admin', 'crear-cuenta-restaurante', 'nombrar'];
const [nombre, ...resto] = process.argv.slice(2);
if (!PERMITIDOS.includes(nombre)) {
  console.error(`Error: escribe uno de estos: ${PERMITIDOS.slice(1).join(', ')}`);
  process.exit(1);
}
for (const parte of C.PARTES) {
  const url = C.leerVariable(path.join('/claves', C.REPARTO[parte].servicio, '.env'), 'DATABASE_URL');
  if (!url) { console.error('Error: la app todavía no está preparada. Ejecuta antes: docker compose up --build --wait'); process.exit(1); }
  process.env[`${parte.toUpperCase()}_DATABASE_URL`] = url;
}
if (nombre === 'demo') process.env.COMANDO_DEMO = 'docker compose run --rm demo';
const guion = path.join(C.RAIZ, 'base-de-datos', `${nombre}.js`);
const { status } = require('child_process').spawnSync(process.execPath, [guion, ...resto], { stdio: 'inherit' });
process.exit(status ?? 1);
