// Lo que comparten los scripts de esta carpeta y las pruebas: qué base tiene cada tabla,
// cómo se conectan y cómo se leen y escriben los .env. Nunca muestra una clave.
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Writable } = require('stream');

const RAIZ = path.resolve(__dirname, '..');
const { Client, Pool } = require(path.join(RAIZ, 'backend/ms1-autenticacion/node_modules/pg'));

// Con otro prefijo se crea una instalación aparte, por ejemplo para probar los pasos del README.
const PREFIJO = process.env.DELIVEO_PREFIJO || 'deliveo_';
if (!/^deliveo_[a-z0-9_]*$/.test(PREFIJO)) throw new Error('DELIVEO_PREFIJO debe empezar por deliveo_');

// Cada servicio con datos tiene su base y un usuario con el mismo nombre.
const REPARTO = {
  autenticacion: { servicio: 'ms1-autenticacion', tablas: ['users', 'refresh_tokens', 'password_reset_tokens', 'two_factor_codes'] },
  menu: { servicio: 'ms2-menu', tablas: ['restaurants', 'restaurant_hours', 'categories', 'products', 'product_extras', 'favorites'] },
  pedidos: {
    servicio: 'ms3-pedidos',
    tablas: ['addresses', 'coupons', 'orders', 'order_items', 'order_item_extras', 'order_status_history', 'coupon_usage', 'notifications', 'pending_events',
      'courier_cash_receipts', 'settlements', 'reviews', 'review_products', 'order_issues', 'order_events', 'courier_locations'],
  },
  pagos: { servicio: 'ms4-pagos', tablas: ['payments', 'saved_cards', 'pending_events'] },
};
const PARTES = Object.keys(REPARTO);
// Las que no existían en la base antigua, cuando todo estaba junto: migrar.js no las busca allí.
const TABLAS_NUEVAS = ['restaurants', 'restaurant_hours', 'pending_events', 'courier_cash_receipts', 'settlements', 'reviews',
  'review_products', 'order_issues', 'order_events', 'courier_locations'];
const nombreBase = (parte) => PREFIJO + parte;
const SERVICIOS = ['ms0-api-gateway', ...PARTES.map((p) => REPARTO[p].servicio)];

const rutaEnv = (servicio) => path.join(RAIZ, 'backend', servicio, '.env');
const leerVariable = (archivo, clave) => {
  if (!fs.existsSync(archivo)) return undefined;
  const linea = fs.readFileSync(archivo, 'utf8').split(/\r?\n/).filter((l) => l.startsWith(`${clave}=`)).pop();
  return linea?.slice(clave.length + 1).trim() || undefined;
};
/** Cambia o añade variables sin tocar el resto del archivo. Un valor null quita la línea. */
const ponerVariables = (archivo, variables) => {
  let lineas = fs.existsSync(archivo) ? fs.readFileSync(archivo, 'utf8').split(/\r?\n/) : [];
  for (const [clave, valor] of Object.entries(variables)) {
    const i = lineas.findIndex((l) => l.startsWith(`${clave}=`));
    if (i > -1) lineas = lineas.filter((l, n) => n === i || !l.startsWith(`${clave}=`));
    if (valor === null) lineas = lineas.filter((l) => !l.startsWith(`${clave}=`));
    else if (i > -1) lineas[i] = `${clave}=${valor}`;
    else { while (lineas.length && !lineas[lineas.length - 1].trim()) lineas.pop(); lineas.push(`${clave}=${valor}`, ''); }
  }
  fs.writeFileSync(archivo, lineas.join('\n'));
};

/** Conexión de un servicio. Antes del cambio final la nueva está en DATABASE_URL_NUEVA. Las pruebas la dan por entorno. */
const urlDeParte = (parte) => {
  const dada = process.env[`${parte.toUpperCase()}_DATABASE_URL`];
  if (dada) return dada;
  const archivo = rutaEnv(REPARTO[parte].servicio);
  const url = leerVariable(archivo, 'DATABASE_URL_NUEVA') || leerVariable(archivo, 'DATABASE_URL');
  if (!url || new URL(url).pathname !== `/${nombreBase(parte)}`) {
    throw new Error(`${REPARTO[parte].servicio}/.env no apunta a ${nombreBase(parte)}. Ejecuta antes base-de-datos/crear-bases.js`);
  }
  return url;
};

// Las fechas son de Ecuador en cualquier computadora
const ZONA = 'America/Guayaquil';
const conectar = async (url, { soloLectura = false } = {}) => {
  const cliente = new Client({ connectionString: url, options: `-c TimeZone=${ZONA}${soloLectura ? ' -c default_transaction_read_only=on' : ''}` });
  cliente.on('error', () => {});
  await cliente.connect();
  return cliente;
};

// El esquema de una base es su archivo inicial más los cambios posteriores, en orden.
// Una instalación nueva y una actualizada pasan por los mismos archivos: así terminan iguales.
const CAMBIOS = path.join(__dirname, 'cambios');
const leerSql = (...ruta) => fs.readFileSync(path.join(...ruta), 'utf8');
const leerCambio = (cambio, parte) => leerSql(CAMBIOS, cambio, `${parte}.sql`);

/** Crea las tablas de una base vacía. Con cambios = [] queda como antes de la sesión 5. */
const aplicarEsquema = async (cliente, parte, cambios = fs.readdirSync(CAMBIOS).sort()) => {
  await cliente.query('BEGIN');
  try {
    for (const sql of [leerSql(__dirname, `${parte}.sql`), ...cambios.map((c) => leerCambio(c, parte))]) await cliente.query(sql);
    await cliente.query('COMMIT');
  } catch (error) { await cliente.query('ROLLBACK'); throw error; }
};

// Preguntas por la terminal. También acepta las respuestas por una tubería, una por línea.
let entrada;
const preguntar = async (texto, { oculto = false } = {}) => {
  if (!entrada) {
    const salida = new Writable({ write(trozo, _, listo) { if (!salida.muda) process.stdout.write(trozo); listo(); } });
    const rl = readline.createInterface({ input: process.stdin, output: salida, terminal: process.stdin.isTTY });
    entrada = { salida, rl, lineas: rl[Symbol.asyncIterator]() };
  }
  process.stdout.write(texto);
  entrada.salida.muda = oculto;
  const { value = '' } = await entrada.lineas.next();
  entrada.salida.muda = false;
  if (oculto) process.stdout.write('\n');
  return value.trim();
};
const dejarDePreguntar = () => { entrada?.rl.close(); entrada = null; };

module.exports = { RAIZ, PREFIJO, ZONA, REPARTO, PARTES, TABLAS_NUEVAS, leerCambio, SERVICIOS, Client, Pool, nombreBase, rutaEnv, leerVariable, ponerVariables, urlDeParte, conectar, aplicarEsquema, preguntar, dejarDePreguntar };
