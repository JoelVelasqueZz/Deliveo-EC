// Uso:  node database/crear-bases.js               crea las bases, los usuarios y los .env que falten
//       node database/crear-bases.js --accesos     además, cada usuario solo podrá conectarse a su base (pg_hba.conf)
//       node database/crear-bases.js --sin-activar deja la conexión nueva en DATABASE_URL_NUEVA, sin cambiar la actual
//       node database/crear-bases.js --activar     pasa DATABASE_URL_NUEVA a DATABASE_URL
// Pide la contraseña de un administrador de PostgreSQL, o la lee de ADMIN_DATABASE_URL. No la guarda.
// Se puede repetir: no borra nada y conserva lo que ya exista.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Writable } = require('stream');
const readline = require('readline');
const C = require('./comun');

const opcion = (nombre) => process.argv.includes(`--${nombre}`);
const USUARIO_PRUEBAS = 'deliveo_pruebas';
const ENV_PRUEBAS = path.join(C.RAIZ, 'pruebas/.env');
const nuevaClave = () => crypto.randomBytes(32).toString('base64url');

const preguntar = (texto, { oculto = false } = {}) => new Promise((ok) => {
  const salida = new Writable({ write(trozo, _, listo) { if (!salida.muda) process.stdout.write(trozo); listo(); } });
  const rl = readline.createInterface({ input: process.stdin, output: salida, terminal: true });
  rl.question(texto, (respuesta) => { rl.close(); if (oculto) process.stdout.write('\n'); ok(respuesta.trim()); });
  salida.muda = oculto;
});

async function urlAdmin() {
  if (process.env.ADMIN_DATABASE_URL) return new URL(process.env.ADMIN_DATABASE_URL);
  const url = new URL('postgresql://localhost:5432/postgres');
  url.hostname = await preguntar('Servidor PostgreSQL [localhost]: ') || 'localhost';
  url.port = await preguntar('Puerto [5432]: ') || '5432';
  url.username = await preguntar('Usuario administrador [postgres]: ') || 'postgres';
  url.password = encodeURIComponent(await preguntar('Contraseña (no se muestra ni se guarda): ', { oculto: true }));
  return url;
}

// PostgreSQL recibe la clave ya cifrada (SCRAM-SHA-256): así no puede aparecer en su registro.
function cifrar(clave) {
  const sal = crypto.randomBytes(16);
  const vueltas = 4096;
  const base = crypto.pbkdf2Sync(clave, sal, vueltas, 32, 'sha256');
  const hmac = (texto) => crypto.createHmac('sha256', base).update(texto).digest();
  const guardada = crypto.createHash('sha256').update(hmac('Client Key')).digest('base64');
  return `SCRAM-SHA-256$${vueltas}:${sal.toString('base64')}$${guardada}:${hmac('Server Key').toString('base64')}`;
}

const funciona = async (url) => {
  try {
    await (await C.conectar(url)).end();
    return true;
  } catch { return false; }
};

/** Crea el usuario y su base si faltan. Devuelve la conexión. */
async function crear(admin, url, nombre, actual, permisos) {
  const existe = async (sql) => (await admin.query(sql, [nombre])).rows.length > 0;
  const hayUsuario = await existe('SELECT 1 FROM pg_roles WHERE rolname = $1');
  const hayBase = await existe('SELECT 1 FROM pg_database WHERE datname = $1');
  let conexion = actual;
  if (!(hayUsuario && hayBase && actual && await funciona(actual))) {
    const clave = nuevaClave();
    await admin.query(`${hayUsuario ? 'ALTER' : 'CREATE'} ROLE ${nombre} LOGIN NOSUPERUSER ${permisos} NOCREATEROLE NOREPLICATION PASSWORD '${cifrar(clave)}'`);
    const u = new URL(url);
    u.username = nombre; u.password = clave; u.pathname = `/${nombre}`;
    conexion = u.toString();
  }
  if (!hayBase) await admin.query(`CREATE DATABASE ${nombre} ENCODING 'UTF8' TEMPLATE template0`);
  // Por defecto cualquier usuario puede conectarse a una base nueva: en estas, solo el suyo.
  await admin.query(`REVOKE ALL ON DATABASE ${nombre} FROM PUBLIC`);
  await admin.query(`GRANT CONNECT ON DATABASE ${nombre} TO ${nombre}`);
  // El usuario es dueño de sus tablas, no de la base: no puede borrarla ni abrirla a otros.
  const u = new URL(url);
  u.pathname = `/${nombre}`;
  const dentro = await C.conectar(u.toString());
  await dentro.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
  await dentro.query(`GRANT USAGE, CREATE ON SCHEMA public TO ${nombre}`);
  await dentro.end();
  console.log(`${nombre}: ${hayBase ? 'ya existía' : 'creada'}`);
  return conexion;
}

function prepararEnv() {
  const claves = {};
  for (const clave of ['JWT_SECRET', 'INTERNAL_API_SECRET']) {
    claves[clave] = C.SERVICIOS.map((s) => C.leerVariable(C.rutaEnv(s), clave)).find(Boolean) || crypto.randomBytes(48).toString('hex');
  }
  for (const servicio of C.SERVICIOS) {
    const archivo = C.rutaEnv(servicio);
    const ejemplo = path.join(path.dirname(archivo), '.env.example');
    if (!fs.existsSync(archivo)) fs.copyFileSync(ejemplo, archivo);
    const pide = fs.readFileSync(ejemplo, 'utf8');
    // Se añade lo que falte: las claves comunes y los valores que el ejemplo ya trae puestos
    const valores = Object.fromEntries(pide.split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1)]));
    const faltan = Object.entries({ ...valores, ...claves })
      .filter(([k, v]) => k in valores && k !== 'DATABASE_URL' && v && !C.leerVariable(archivo, k));
    C.ponerVariables(archivo, Object.fromEntries(faltan));
  }
}

const MARCA = ['# --- Deliveo EC: cada usuario solo entra a su base ---', '# --- fin de Deliveo EC ---'];
function reglas() {
  const nombres = C.PARTES.map(C.nombreBase);
  const redes = ['127.0.0.1/32', '::1/128'];
  const permitir = (base, usuario) => redes.map((red) => `host    ${base}    ${usuario}    ${red}    scram-sha-256`);
  const usuarios = [...nombres, USUARIO_PRUEBAS].join(',');
  return [
    MARCA[0],
    ...nombres.flatMap((n) => permitir(n, n)),
    ...permitir(`${USUARIO_PRUEBAS},"/^deliveo_pruebas_"`, USUARIO_PRUEBAS),
    `local   all    ${usuarios}    reject`,
    `host    all    ${usuarios}    all    reject`,
    MARCA[1],
  ];
}

/** Añade las reglas al principio de pg_hba.conf. Si PostgreSQL ve algún error, deja el archivo como estaba. */
async function limitarAccesos(admin) {
  const archivo = (await admin.query('SHOW hba_file')).rows[0].hba_file;
  const nuevas = reglas();
  const aMano = (motivo) => console.log(`No se puede cambiar ${archivo} (${motivo}). Repite el comando en una terminal de administrador, o añade tú estas líneas antes de la primera regla y recarga PostgreSQL:\n\n${nuevas.join('\n')}\n`);
  let original;
  try { original = fs.readFileSync(archivo, 'utf8'); } catch (error) { return aMano(error.code); }

  const salto = original.includes('\r\n') ? '\r\n' : '\n';
  const lineas = original.split(/\r?\n/);
  const [desde, hasta] = MARCA.map((m) => lineas.indexOf(m));
  if (desde > -1 && hasta > desde) lineas.splice(desde, hasta - desde + 1);
  const primera = lineas.findIndex((l) => l.trim() && !l.trim().startsWith('#'));
  lineas.splice(primera === -1 ? lineas.length : primera, 0, ...nuevas);

  const copia = `${archivo}.antes-de-deliveo`;
  try {
    if (!fs.existsSync(copia)) fs.writeFileSync(copia, original);
    fs.writeFileSync(archivo, lineas.join(salto));
  } catch (error) { return aMano(error.code); }

  const errores = (await admin.query('SELECT line_number, error FROM pg_hba_file_rules WHERE error IS NOT NULL')).rows;
  if (errores.length) {
    fs.writeFileSync(archivo, original);
    throw new Error(`pg_hba.conf tenía errores y se ha dejado como estaba: ${errores.map((e) => `línea ${e.line_number}: ${e.error}`).join('; ')}`);
  }
  await admin.query('SELECT pg_reload_conf()');
  console.log(`Accesos limitados en ${archivo}. Copia anterior: ${copia}`);
}

function activar() {
  for (const parte of C.PARTES) {
    const { servicio } = C.REPARTO[parte];
    const archivo = C.rutaEnv(servicio);
    const nueva = C.leerVariable(archivo, 'DATABASE_URL_NUEVA');
    if (nueva) C.ponerVariables(archivo, { DATABASE_URL: nueva, DATABASE_URL_NUEVA: null });
    console.log(`${servicio}: ${nueva ? `usa ${C.nombreBase(parte)}` : 'no había nada que activar'}`);
  }
}

async function principal() {
  if (opcion('activar')) return activar();
  const url = await urlAdmin();
  const admin = await C.conectar(url.toString());
  try {
    prepararEnv();
    for (const parte of C.PARTES) {
      const archivo = C.rutaEnv(C.REPARTO[parte].servicio);
      let actual = null;
      try { actual = C.urlDeParte(parte); } catch { /* todavía no está configurada */ }
      const conexion = await crear(admin, url, C.nombreBase(parte), actual, 'NOCREATEDB');
      if (conexion !== actual) {
        C.ponerVariables(archivo, opcion('sin-activar') ? { DATABASE_URL_NUEVA: conexion } : { DATABASE_URL: conexion, DATABASE_URL_NUEVA: null });
      }
      const cliente = await C.conectar(conexion);
      const { rows } = await cliente.query("SELECT 1 FROM pg_tables WHERE schemaname = 'public' LIMIT 1");
      if (rows.length === 0) await C.aplicarEsquema(cliente, parte);
      await cliente.end();
    }
    if (C.PREFIJO === 'deliveo_') {
      const conexion = await crear(admin, url, USUARIO_PRUEBAS, C.leerVariable(ENV_PRUEBAS, 'PRUEBAS_DATABASE_URL'), 'CREATEDB');
      C.ponerVariables(ENV_PRUEBAS, { PRUEBAS_DATABASE_URL: conexion });
      if (opcion('accesos')) await limitarAccesos(admin);
    }
  } finally { await admin.end(); }
}

principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
