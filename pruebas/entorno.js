// Entorno aislado para las pruebas de seguridad.
// Crea cuatro bases NUEVAS (una por servicio, con los esquemas de base-de-datos/) y usuarios inventados,
// levanta los cinco servicios en otros puertos y lo borra todo al terminar.
// Usa el usuario deliveo_pruebas de PostgreSQL, que no puede entrar a las bases reales,
// y ninguna clave real de Google o Gmail.
const fs = require('fs');
const os = require('os');
const net = require('net');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

process.env.TZ = 'America/Guayaquil'; // la misma que usan los servicios
const RAIZ = path.resolve(__dirname, '..');
const modulo = (nombre) => require(path.join(RAIZ, 'backend/ms1-autenticacion/node_modules', nombre));
const BASES = require('../base-de-datos/comun');
const { Client, Pool, PARTES, REPARTO } = BASES;
const bcrypt = modulo('bcrypt');
const jwt = modulo('jsonwebtoken');
const speakeasy = modulo('speakeasy');

// Cada lote usa su propia base y sus propios puertos, para poder correr varios a la vez.
const LOTE = Number(process.env.PRUEBAS_LOTE || 0);
const BD = `deliveo_pruebas_lote${LOTE}`;
const baseDe = (parte) => `${BD}_${parte}`;
const P0 = Number(process.env.PRUEBAS_PUERTO || 4100 + LOTE * 100);
const PUERTOS = { 'ms0-api-gateway': P0, 'ms1-autenticacion': P0 + 1, 'ms2-menu': P0 + 2, 'ms3-pedidos': P0 + 3, 'ms4-pagos': P0 + 4 };
const PUERTO_GOOGLE = P0 + 90;
const FRONTEND = 'http://localhost:4173';
const GW = `http://127.0.0.1:${PUERTOS['ms0-api-gateway']}`;
// La clave de sesiones que estuvo escrita en el codigo. No esta en Git: se lee de pruebas/.env, y su huella
// tiene que ser una de las que rechazan los servicios. Sin ella, las pruebas que la usan salen como no probadas.
const secretoPublicado = () => {
  const secreto = BASES.leerVariable(path.join(__dirname, '.env'), 'SECRETO_ANTIGUO');
  if (!secreto) throw Object.assign(new Error('falta SECRETO_ANTIGUO en pruebas/.env'), { sinProbar: true });
  const huella = crypto.createHash('sha256').update(secreto).digest('hex');
  const rechazadas = fs.readFileSync(path.join(RAIZ, 'backend/ms1-autenticacion/src/configuracion/entorno.js'), 'utf8');
  if (!rechazadas.includes(huella)) throw new Error('SECRETO_ANTIGUO no es la clave que rechazan los servicios');
  return secreto;
};
const CLAVE = 'Clave-De-Prueba-1';

function urlBase() {
  const url = BASES.leerVariable(path.join(__dirname, '.env'), 'PRUEBAS_DATABASE_URL');
  if (!url) throw new Error('Falta pruebas/.env. Lo crea: node base-de-datos/crear-bases.js');
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('Las pruebas solo se ejecutan contra un PostgreSQL local');
  return new URL(url);
}
const urlDe = (bd) => { const u = urlBase(); u.pathname = '/' + bd; return u.toString(); };
const parteDe = (servicio) => PARTES.find((p) => REPARTO[p].servicio === servicio);

const comoAdmin = async (hacer) => {
  const admin = await BASES.conectar(urlBase().toString());
  try { await hacer(admin); } finally { await admin.end(); }
};
const borrarBases = (nombres = PARTES.map(baseDe)) => comoAdmin(async (admin) => {
  for (const n of nombres) {
    for (let intento = 1; ; intento++) {
      try { await admin.query(`DROP DATABASE IF EXISTS ${n} WITH (FORCE)`); break; } catch (error) {
        // PostgreSQL puede estar limpiando la base (autovacuum), y este usuario no puede interrumpirlo: dura muy poco
        if (error.code !== '42501' || intento === 20) throw error;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
});

async function crearBases() {
  await borrarBases();
  await comoAdmin(async (admin) => { for (const p of PARTES) await admin.query(`CREATE DATABASE ${baseDe(p)} TEMPLATE template0`); });
  const bases = {};
  for (const parte of PARTES) {
    const c = await BASES.conectar(urlDe(baseDe(parte)));
    await BASES.aplicarEsquema(c, parte);
    await c.end();
    bases[parte] = new Pool({ connectionString: urlDe(baseDe(parte)), max: 2 });
    bases[parte].on('error', () => {}); // al borrar la base se cortan las conexiones
  }
  return bases;
}

/** Las pruebas miran tablas de todos los servicios: cada consulta va a la base de la suya. */
const dirigir = (bases) => ({
  query(sql, valores) {
    const tabla = sql.match(/\b(?:FROM|INTO|UPDATE)\s+(\w+)/i)[1];
    return bases[PARTES.find((p) => REPARTO[p].tablas.includes(tabla))].query(sql, valores);
  },
});

const abierto = (puerto, host = '127.0.0.1') => new Promise((ok) => {
  const s = net.connect({ port: puerto, host, timeout: 1500 });
  s.on('connect', () => { s.destroy(); ok(true); });
  s.on('error', () => ok(false));
  s.on('timeout', () => { s.destroy(); ok(false); });
});
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// Google de mentira: devuelve el perfil que pida la prueba.
const google = { perfil: null };
function levantarGoogle() {
  const srv = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/auth?')) { // el navegador vuelve a la app como si la persona hubiera aceptado
      const q = new URL(req.url, 'http://x').searchParams; const vuelta = new URL(q.get('redirect_uri'));
      vuelta.searchParams.set('code', 'abc'); if (q.get('state')) vuelta.searchParams.set('state', q.get('state'));
      res.statusCode = 302; res.setHeader('Location', vuelta.toString()); return res.end();
    }
    if (req.url.startsWith('/token')) return res.end(JSON.stringify({ access_token: 'x', token_type: 'Bearer' }));
    res.end(JSON.stringify(google.perfil));
  });
  return new Promise((ok) => srv.listen(PUERTO_GOOGLE, '127.0.0.1', () => ok(srv)));
}

/** Lo que cada servicio tiene en su .env: solo la conexión a su base. */
const envDe = (env, servicio) => ({
  SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, TEMP: os.tmpdir(), NODE_PATH: path.join(RAIZ, 'backend', servicio, 'node_modules'),
  ...env, ...(parteDe(servicio) && { DATABASE_URL: urlDe(baseDe(parteDe(servicio))) }),
});

function lanzar(backend, servicio, env, registro, puerto = PUERTOS[servicio]) {
  const extra = servicio === 'ms1-autenticacion' ? ['-r', path.join(__dirname, 'google-falso.js')] : [];
  const p = spawn(process.execPath, [...extra, path.join(backend, servicio, 'src/index.js')], {
    cwd: __dirname, // este .env solo tiene la conexión de pruebas: ninguna clave real llega a los servicios
    env: { ...envDe(env, servicio), PORT: String(puerto) },
  });
  p.stdout.on('data', (d) => registro.push(d.toString()));
  p.stderr.on('data', (d) => registro.push(d.toString()));
  return p;
}

const esperarPuerto = async (puerto, abrir = true) => {
  for (let i = 0; i < 100; i++) { if (await abierto(puerto) === abrir) return true; await pausa(abrir ? 150 : 30); }
  return false;
};

async function levantar({ backend, secreto }) {
  for (const p of [...Object.values(PUERTOS), PUERTO_GOOGLE]) if (await abierto(p)) throw new Error(`El puerto ${p} esta ocupado`);
  const bases = await crearBases();
  const pool = dirigir(bases);
  // Abierto las 24 horas: ninguna prueba depende de la hora en que corra
  const restaurante = (await crearRestaurante({ bases }, { name: 'Restaurante de prueba' })).id;
  const correos = fs.mkdtempSync(path.join(os.tmpdir(), 'deliveo-correos-'));
  const url = (s) => `http://127.0.0.1:${PUERTOS[s]}`;
  const env = {
    NODE_ENV: 'development', JWT_SECRET: secreto, JWT_EXPIRES_IN: '7d', INTERNAL_API_SECRET: crypto.randomBytes(48).toString('hex'),
    AUTH_SERVICE_URL: url('ms1-autenticacion'), MENU_SERVICE_URL: url('ms2-menu'), ORDER_SERVICE_URL: url('ms3-pedidos'), PAYMENT_SERVICE_URL: url('ms4-pagos'),
    FRONTEND_URL: FRONTEND, GOOGLE_CLIENT_ID: 'prueba', GOOGLE_CLIENT_SECRET: 'prueba', GOOGLE_CALLBACK_URL: `${GW}/api/auth/google/callback`,
    PRUEBAS_GOOGLE: `http://127.0.0.1:${PUERTO_GOOGLE}`, LIVE_RECHECK_SECONDS: '3', MAIL_MODE: 'archivo', MAIL_DIR: correos, RECEIPTS_DIR: path.join(correos, 'comprobantes'),
  };
  const registro = [];
  const srvGoogle = await levantarGoogle();
  const procesos = {};
  /** Para probar qué pasa si un servicio se cae y vuelve. */
  const encender = async (s) => { procesos[s] = lanzar(backend, s, env, registro); return esperarPuerto(PUERTOS[s]); };
  const apagar = async (s) => { procesos[s].kill(); return esperarPuerto(PUERTOS[s], false); };
  const cerrar = async () => {
    Object.values(procesos).forEach((p) => p.kill());
    srvGoogle.close();
    await pausa(300);
    await Promise.all(Object.values(bases).map((b) => b.end()));
    await borrarBases();
    fs.rmSync(correos, { recursive: true, force: true });
  };
  const listos = await Promise.all(Object.keys(PUERTOS).map(async (s) => [s, await encender(s)]));
  const caido = listos.find(([, listo]) => !listo);
  if (caido) { console.error(registro.join('').slice(-3000)); await cerrar(); throw new Error(`${caido[0]} no arranco`); }
  return { pool, bases, restaurante, correos, registro, env, cerrar, encender, apagar, url, backend };
}

// Peticion HTTP sencilla. No sigue redirecciones.
async function pedir(metodo, url, { token, cuerpo, cabeceras, archivo } = {}) {
  const r = await fetch(url.startsWith('http') ? url : GW + url, {
    method: metodo, redirect: 'manual', signal: AbortSignal.timeout(15000),
    headers: { ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }), ...(archivo && { 'Content-Type': archivo.tipo }), ...(token && { Authorization: `Bearer ${token}` }), ...cabeceras },
    body: archivo ? archivo.contenido : cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  let datos; try { datos = JSON.parse(texto); } catch { datos = {}; }
  return { estado: r.status, datos, texto, cabeceras: r.headers };
}

let contador = 0;
let hashClave;
async function crearUsuario(e, campos = {}) {
  hashClave = hashClave || await bcrypt.hash(CLAVE, 10);
  const u = { email: `persona${++contador}@prueba.invalid`, name: `Persona ${contador}`, phone: '0000000000', role: 'customer', is_active: true, two_factor_enabled: false, two_factor_method: null, totp_secret: null, google_id: null, restaurant_id: null, has_password: campos.google_id ? null : true, ...campos };
  const r = await e.pool.query(
    `INSERT INTO users (email,password_hash,name,phone,role,is_active,two_factor_enabled,two_factor_method,totp_secret,google_id,has_password,restaurant_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [u.email, hashClave, u.name, u.phone, u.role, u.is_active, u.two_factor_enabled, u.two_factor_method, u.totp_secret, u.google_id, u.has_password, u.restaurant_id]);
  const usuario = r.rows[0];
  // Token valido firmado con el secreto del entorno: equivale a haber iniciado sesion.
  usuario.token = jwt.sign({ userId: usuario.id, email: usuario.email, role: usuario.role }, e.env.JWT_SECRET, { expiresIn: '15m' });
  return usuario;
}

const TODO_EL_DIA = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day_of_week: d, opens: '00:00', closes: '00:00' }));
const ponerHorario = async (e, id, horas) => {
  await e.bases.menu.query('DELETE FROM restaurant_hours WHERE restaurant_id=$1', [id]);
  for (const h of horas) await e.bases.menu.query('INSERT INTO restaurant_hours (restaurant_id,day_of_week,opens,closes) VALUES ($1,$2,$3,$4)', [id, h.day_of_week, h.opens, h.closes]);
};
/** Un horario relativo a ahora, por ejemplo cerrado ahora y abierto dentro de 3 horas. Da igual a que hora corra la prueba. */
const turnoRelativo = (desdeMinutos, duracion) => {
  const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const inicio = new Date(Date.now() + desdeMinutos * 60000); const fin = new Date(inicio.getTime() + duracion * 60000);
  return [{ day_of_week: inicio.getDay(), opens: hhmm(inicio), closes: hhmm(fin) }];
};
async function crearRestaurante(e, { hours = TODO_EL_DIA, ...campos } = {}) {
  const r = { name: `Restaurante ${crypto.randomBytes(4).toString('hex')}`, ...campos }; const columnas = Object.keys(r);
  const { rows: [fila] } = await e.bases.menu.query(`INSERT INTO restaurants (${columnas}) VALUES (${columnas.map((_, i) => `$${i + 1}`)}) RETURNING *`, Object.values(r));
  await ponerHorario(e, fila.id, hours);
  return fila;
}
/** Un restaurante con su cuenta (.cuenta) y un producto (.producto). */
async function crearLocal(e, campos) {
  const local = await crearRestaurante(e, campos);
  local.cuenta = await crearUsuario(e, { role: 'restaurant', restaurant_id: local.id });
  local.producto = await crearProducto(e, 10, local.id);
  return local;
}

async function crearProducto(e, precio = 10, restaurante = e.restaurante) {
  const c = await e.pool.query(`INSERT INTO categories (name,restaurant_id) VALUES ('Categoria',$1) RETURNING id`, [restaurante]);
  const r = await e.pool.query(`INSERT INTO products (category_id,name,price,restaurant_id) VALUES ($1,'Producto',$2,$3) RETURNING *`, [c.rows[0].id, precio, restaurante]);
  return r.rows[0];
}
async function crearPedido(e, usuario, campos = {}) {
  const o = { status: 'pending', total: 20, payment_method: 'cash', payment_status: 'pending', delivery_person_id: null, ...campos };
  const r = await e.pool.query(
    `INSERT INTO orders (user_id,status,subtotal,total,payment_method,payment_status,delivery_person_id,restaurant_id,street,city) VALUES ($1,$2,20,$3,$4,$5,$6,$7,'Calle Secreta 123','Ciudad') RETURNING *`,
    [usuario.id, o.status, o.total, o.payment_method, o.payment_status, o.delivery_person_id, e.restaurante]);
  return r.rows[0];
}
async function crearPago(e, pedido, campos = {}) {
  const r = await e.pool.query(
    `INSERT INTO payments (order_id,amount,status,payment_method,transaction_id,user_id,restaurant_id) VALUES ($1,$2,$3,'card',$4,$5,$6) RETURNING *`,
    [pedido.id, pedido.total, campos.status || 'completed', campos.transaction_id || `TXN-${crypto.randomUUID()}`, pedido.user_id, pedido.restaurant_id]);
  return r.rows[0];
}
async function crearCupon(e, campos = {}) {
  const c = { code: 'CUPON' + crypto.randomBytes(4).toString('hex').toUpperCase(), type: 'percentage', value: 20, min_amount: null, max_uses_per_user: 1, valid_until: null, active: true, ...campos };
  const r = await e.pool.query(
    `INSERT INTO coupons (code,name,type,value,min_amount,max_uses_per_user,valid_until,active) VALUES ($1,'Cupon',$2,$3,$4,$5,$6,$7) RETURNING *`,
    [c.code, c.type, c.value, c.min_amount, c.max_uses_per_user, c.valid_until, c.active]);
  return r.rows[0];
}
// Archivos pequeños pero reales, para los comprobantes.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCEAdYf/9k=', 'base64');
const PDF = (() => {
  const partes = ['1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n', '2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n', '3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>\nendobj\n'];
  let texto = '%PDF-1.4\n'; const pos = [];
  partes.forEach((p) => { pos.push(texto.length); texto += p; });
  const xref = texto.length;
  texto += `xref\n0 4\n0000000000 65535 f \n${pos.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size 4/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(texto, 'latin1');
})();
const ARCHIVOS = { png: { contenido: PNG, tipo: 'image/png' }, jpg: { contenido: JPG, tipo: 'image/jpeg' }, pdf: { contenido: PDF, tipo: 'application/pdf' } };
const subirComprobante = (pedido, usuario, archivo = ARCHIVOS.png) => pedir('PUT', `/api/orders/${pedido.id}/receipt`, { token: usuario.token, archivo });

const direccion = { street: 'Calle Falsa 1', city: 'Ciudad' };
const pedidoDe = (producto, extra = {}) => ({ items: [{ product_id: producto.id, quantity: 1 }], payment_method: 'cash', delivery_address: direccion, ...extra });

// Ejecuta ahora las tareas automaticas de ms3-pedidos, que en marcha corren cada minuto.
function ejecutarTareas(e) {
  return new Promise((ok, mal) => {
    const p = spawn(process.execPath, ['-e', `const s=require(${JSON.stringify(path.join(e.backend, 'ms3-pedidos/src/servicios/tareas-pedidos.js'))});(async()=>{await s.revisarPedidos();setTimeout(()=>process.exit(0),300)})()`], {
      cwd: __dirname, env: envDe(e.env, 'ms3-pedidos'),
    });
    p.stdout.on('data', (d) => e.registro.push(d.toString())); p.stderr.on('data', (d) => e.registro.push(d.toString()));
    p.on('exit', (c) => (c === 0 ? ok() : mal(new Error(`las tareas automaticas terminaron con ${c}`))));
  });
}

async function leerCorreo(e, para, intentos = 20) {
  for (let i = 0; i < intentos; i++) {
    const hallados = fs.readdirSync(e.correos).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(e.correos, f), 'utf8'))).filter((m) => m.para === para);
    if (hallados.length) return hallados[hallados.length - 1];
    await pausa(100);
  }
  return null;
}

async function correosDe(e, para) {
  await pausa(200);
  return fs.readdirSync(e.correos).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(e.correos, f), 'utf8'))).filter((m) => m.para === para);
}

module.exports = { BASES, baseDe, correosDe, RAIZ, GW, BD, modulo, urlDe, comoAdmin, borrarBases, envDe, PUERTOS, FRONTEND, CLAVE, secretoPublicado, google, jwt, speakeasy, bcrypt, lanzar, levantar, abierto, pausa, pedir, crearUsuario, crearRestaurante, crearLocal, ponerHorario, turnoRelativo, TODO_EL_DIA, crearProducto, crearPedido, crearPago, crearCupon, pedidoDe, direccion, leerCorreo, ARCHIVOS, subirComprobante, ejecutarTareas };
