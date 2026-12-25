// Lo ejecuta compose.yaml antes de encender los servicios. Usa los mismos scripts que la instalación manual.
// Se puede repetir: conserva las claves y los datos de los volúmenes, y no repite los ejemplos.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const C = require('../base-de-datos/comun');

const CLAVES = '/claves';
const guion = (nombre, args = [], opciones = {}) => execFileSync(process.execPath, [path.join(C.RAIZ, 'base-de-datos', nombre), ...args], { stdio: 'inherit', ...opciones });
const guardado = (servicio) => path.join(CLAVES, servicio, '.env');

const hayAlgo = async (parte, tabla) => {
  const cliente = await C.conectar(C.urlDeParte(parte), { soloLectura: true });
  try { return (await cliente.query(`SELECT 1 FROM ${tabla} LIMIT 1`)).rows.length > 0; } finally { await cliente.end(); }
};

(async () => {
  for (const s of C.SERVICIOS) if (fs.existsSync(guardado(s))) fs.copyFileSync(guardado(s), C.rutaEnv(s));

  const admin = new URL('postgresql://postgres@bd:5432/postgres');
  admin.password = fs.readFileSync('/admin/clave', 'utf8').trim();
  guion('crear-bases.js', [], { env: { ...process.env, ADMIN_DATABASE_URL: admin.toString() } });

  // Cada servicio recibe solo su archivo, en su propio volumen, y solo él puede leerlo
  for (const s of C.SERVICIOS) {
    fs.copyFileSync(C.rutaEnv(s), guardado(s));
    fs.chownSync(guardado(s), 1000, 1000);
    fs.chmodSync(guardado(s), 0o400);
  }

  if (!await hayAlgo('menu', 'restaurants')) guion('ejemplo.js');
  console.log('Listo. Abre http://localhost:5180');
  // No se crea ninguna cuenta por su cuenta: las de prueba tienen una contraseña pública
  if (!await hayAlgo('autenticacion', 'users')) console.log('Para tener cuentas de prueba y actividad: docker compose run --rm demo');
})().catch((error) => { console.error('Error:', error.message); process.exit(1); });
