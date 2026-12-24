// Entorno aislado para las pruebas de seguridad.
// Crea una base NUEVA a partir de database/schema.sql con usuarios inventados,
// levanta los cinco servicios en otros puertos y lo borra todo al terminar.
// Nunca usa la base SistemaComida ni las claves reales de Google o Resend.
const fs = require('fs');
const os = require('os');
const net = require('net');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
const modulo = (nombre) => require(path.join(RAIZ, 'backend/auth-service/node_modules', nombre));
const { Client, Pool } = modulo('pg');
const bcrypt = modulo('bcrypt');
const jwt = modulo('jsonwebtoken');
const speakeasy = modulo('speakeasy');

// Cada lote usa su propia base y sus propios puertos, para poder correr varios a la vez.
const LOTE = Number(process.env.PRUEBAS_LOTE || 0);
const BD = `deliveo_pruebas_seguridad_${LOTE}`;
const P0 = 4100 + LOTE * 100;
const PUERTOS = { 'api-gateway': P0, 'auth-service': P0 + 1, 'menu-service': P0 + 2, 'order-service': P0 + 3, 'payment-service': P0 + 4 };
const PUERTO_GOOGLE = P0 + 90;
const FRONTEND = 'http://localhost:4173';
const GW = `http://127.0.0.1:${PUERTOS['api-gateway']}`;
// El secreto que estuvo escrito en el codigo. Se lee del historial para no volver a publicarlo.
const SECRETO_PUBLICADO = (() => {
  const viejo = execFileSync('git', ['show', '6b98176:backend/api-gateway/src/index.js'], { cwd: RAIZ, encoding: 'utf8' });
  return viejo.match(/JWT_SECRET\s*\|\|\s*'([^']+)'/)[1];
})();
const CLAVE = 'Clave-De-Prueba-1';

function urlBase() {
  const env = fs.readFileSync(path.join(RAIZ, 'backend/auth-service/.env'), 'utf8');
  const url = new URL(env.match(/^DATABASE_URL=(.*)$/m)[1].trim());
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Las pruebas solo se ejecutan contra un PostgreSQL local');
  return url;
}
const urlDe = (bd) => { const u = urlBase(); u.pathname = '/' + bd; return u.toString(); };

async function crearBase() {
  const admin = new Client({ connectionString: urlDe('postgres') });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${BD} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${BD}`);
  await admin.end();
  const c = new Client({ connectionString: urlDe(BD) });
  await c.connect();
  const esquema = fs.readFileSync(path.join(RAIZ, 'database/schema.sql'), 'utf8').split('\n').filter((l) => !l.startsWith('\\')).join('\n');
  await c.query(esquema);
  await c.end();
  const pool = new Pool({ connectionString: urlDe(BD) });
  pool.on('error', () => {}); // al borrar la base se cortan las conexiones
  return pool;
}

async function borrarBase(pool) {
  await pool.end();
  const admin = new Client({ connectionString: urlDe('postgres') });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${BD} WITH (FORCE)`);
  await admin.end();
}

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

function lanzar(backend, servicio, env, registro, puerto = PUERTOS[servicio]) {
  const extra = servicio === 'auth-service' ? ['-r', path.join(__dirname, 'google-falso.js')] : [];
  const p = spawn(process.execPath, [...extra, path.join(backend, servicio, 'src/index.js')], {
    cwd: __dirname, // aqui no hay .env: ninguna clave real llega a los servicios
    env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, TEMP: os.tmpdir(), NODE_PATH: path.join(RAIZ, 'backend', servicio, 'node_modules'), ...env, PORT: String(puerto) },
  });
  p.stdout.on('data', (d) => registro.push(d.toString()));
  p.stderr.on('data', (d) => registro.push(d.toString()));
  return p;
}

async function levantar({ backend, secreto }) {
  for (const p of [...Object.values(PUERTOS), PUERTO_GOOGLE]) if (await abierto(p)) throw new Error(`El puerto ${p} esta ocupado`);
  const pool = await crearBase();
  const correos = fs.mkdtempSync(path.join(os.tmpdir(), 'deliveo-correos-'));
  const url = (s) => `http://127.0.0.1:${PUERTOS[s]}`;
  const env = {
    NODE_ENV: 'development', JWT_SECRET: secreto, JWT_EXPIRES_IN: '7d', DATABASE_URL: urlDe(BD), PRUEBAS_BD: BD,
    AUTH_SERVICE_URL: url('auth-service'), MENU_SERVICE_URL: url('menu-service'), ORDER_SERVICE_URL: url('order-service'), PAYMENT_SERVICE_URL: url('payment-service'),
    FRONTEND_URL: FRONTEND, GOOGLE_CLIENT_ID: 'prueba', GOOGLE_CLIENT_SECRET: 'prueba', GOOGLE_CALLBACK_URL: `${GW}/api/auth/google/callback`,
    PRUEBAS_GOOGLE: `http://127.0.0.1:${PUERTO_GOOGLE}`, MAIL_MODE: 'archivo', MAIL_DIR: correos, RECEIPTS_DIR: path.join(correos, 'comprobantes'),
  };
  const registro = [];
  const srvGoogle = await levantarGoogle();
  const procesos = Object.keys(PUERTOS).map((s) => lanzar(backend, s, env, registro));
  const cerrar = async () => {
    procesos.forEach((p) => p.kill());
    srvGoogle.close();
    await pausa(300);
    await borrarBase(pool);
    fs.rmSync(correos, { recursive: true, force: true });
  };
  for (const [s, p] of Object.entries(PUERTOS)) {
    let listo = false;
    for (let i = 0; i < 100 && !listo; i++) { listo = await abierto(p); if (!listo) await pausa(150); }
    if (!listo) { console.error(registro.join('').slice(-3000)); await cerrar(); throw new Error(`${s} no arranco`); }
  }
  return { pool, correos, registro, env, cerrar, url, backend };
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
  const u = { email: `persona${++contador}@prueba.invalid`, name: `Persona ${contador}`, phone: '0000000000', role: 'customer', is_active: true, two_factor_enabled: false, two_factor_method: null, totp_secret: null, google_id: null, ...campos };
  const r = await e.pool.query(
    `INSERT INTO users (email,password_hash,name,phone,role,is_active,two_factor_enabled,two_factor_method,totp_secret,google_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [u.email, hashClave, u.name, u.phone, u.role, u.is_active, u.two_factor_enabled, u.two_factor_method, u.totp_secret, u.google_id]);
  const usuario = r.rows[0];
  // Token valido firmado con el secreto del entorno: equivale a haber iniciado sesion.
  usuario.token = jwt.sign({ userId: usuario.id, email: usuario.email, role: usuario.role }, e.env.JWT_SECRET, { expiresIn: '15m' });
  return usuario;
}

async function crearProducto(e, precio = 10) {
  const c = await e.pool.query(`INSERT INTO categories (name) VALUES ('Categoria') RETURNING id`);
  const r = await e.pool.query(`INSERT INTO products (category_id,name,price) VALUES ($1,'Producto',$2) RETURNING *`, [c.rows[0].id, precio]);
  return r.rows[0];
}
async function crearPedido(e, usuario, campos = {}) {
  const o = { status: 'pending', total: 20, payment_method: 'cash', payment_token: null, delivery_person_id: null, ...campos };
  const r = await e.pool.query(
    `INSERT INTO orders (user_id,status,subtotal,total,payment_method,payment_token,delivery_person_id,street,city) VALUES ($1,$2,20,$3,$4,$5,$6,'Calle Secreta 123','Ciudad') RETURNING *`,
    [usuario.id, o.status, o.total, o.payment_method, o.payment_token, o.delivery_person_id]);
  return r.rows[0];
}
async function crearPago(e, pedido, campos = {}) {
  const r = await e.pool.query(
    `INSERT INTO payments (order_id,amount,status,payment_method,transaction_id) VALUES ($1,$2,$3,'card',$4) RETURNING *`,
    [pedido.id, pedido.total, campos.status || 'completed', campos.transaction_id || `TXN-${crypto.randomUUID()}`]);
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

// Ejecuta ahora las tareas automaticas del order-service, que en marcha corren cada minuto.
function ejecutarTareas(e) {
  return new Promise((ok, mal) => {
    const p = spawn(process.execPath, ['-e', `const s=require(${JSON.stringify(path.join(e.backend, 'order-service/src/schedulers/orderStatusScheduler.js'))});(async()=>{await s.autoConfirmOrders();await s.autoMarkAsReady();setTimeout(()=>process.exit(0),300)})()`], {
      cwd: __dirname, env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, NODE_PATH: path.join(RAIZ, 'backend/order-service/node_modules'), ...e.env },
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

module.exports = { correosDe, RAIZ, GW, BD, modulo, urlBase, PUERTOS, FRONTEND, CLAVE, SECRETO_PUBLICADO, google, jwt, speakeasy, bcrypt, lanzar, levantar, abierto, pausa, pedir, crearUsuario, crearProducto, crearPedido, crearPago, crearCupon, pedidoDe, direccion, leerCorreo, ARCHIVOS, subirComprobante, ejecutarTareas };
