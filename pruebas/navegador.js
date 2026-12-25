// Uso:  node pruebas/navegador.js    -> levanta la app entera para probarla a mano en http://localhost:4173
//       node pruebas/navegador.js --demo                -> con las cuentas y los tres meses de base-de-datos/demo.js
//       curl -X POST http://127.0.0.1:5095/fin    -> la cierra y borra las bases temporales
// Usa bases temporales con los restaurantes de base-de-datos/ejemplo.json y una cuenta por rol y por restaurante.
// No lee las bases reales ni envía correos: los deja en una carpeta.
process.env.PRUEBAS_LOTE = '9';
const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const T = require('./entorno');
const ejemplo = require('../base-de-datos/ejemplo.json');
const { ponerRestaurante, ponerCupones } = require('../base-de-datos/ejemplo');

const DEMO = process.argv.includes('--demo');
const CONTROL = 5095;
const REGISTRO = path.join(__dirname, 'navegador.log');
const CUENTAS = DEMO ? [] : [
  ['cliente@prueba.test', 'Carla Cliente', 'customer'], ['otro@prueba.test', 'Óscar Otro', 'customer'], ['admin@prueba.test', 'Ana Admin', 'admin'],
  ['repartidor@prueba.test', 'Rafa Reparto', 'delivery'], ['repartidor2@prueba.test', 'Rita Reparto', 'delivery'],
];

/** Los cinco restaurantes de ejemplo.json, cada uno con su cuenta: la-esquina-naranja@prueba.test... */
async function ponerEjemplo(e) {
  await e.bases.menu.query('DELETE FROM restaurants');
  for (const r of ejemplo.restaurantes) {
    const id = await ponerRestaurante(e.bases.menu, r);
    await ponerCupones(e.bases.pedidos, r.cupones, id);
    if (DEMO) continue;
    const email = `${r.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ /g, '-')}@prueba.test`;
    await T.crearUsuario(e, { email, name: r.name, role: 'restaurant', restaurant_id: id });
    CUENTAS.push([email, r.name, 'restaurant']);
  }
  await ponerCupones(e.bases.pedidos, ejemplo.cupones);
}

const ponerDemo = () => {
  const urls = Object.fromEntries(T.BASES.PARTES.map((p) => [`${p.toUpperCase()}_DATABASE_URL`, T.urlDe(T.baseDe(p))]));
  execFileSync(process.execPath, [path.join(T.RAIZ, 'base-de-datos/demo.js')], { stdio: 'inherit', env: { ...process.env, ...urls, CLAVE_DEMO: T.CLAVE } });
};

(async () => {
  const e = await T.levantar({ backend: path.join(T.RAIZ, 'backend'), secreto: crypto.randomBytes(48).toString('hex') });
  let vite;
  const fin = async () => { await vite?.close(); await e.cerrar(); process.exit(0); };
  try {
    // Los servicios escriben en e.registro; aquí se vuelca a un archivo para poder leerlo.
    fs.writeFileSync(REGISTRO, e.registro.join(''));
    e.registro.push = (...lineas) => { fs.appendFileSync(REGISTRO, lineas.join('')); return lineas.length; };
    for (const [email, name, role] of CUENTAS) await T.crearUsuario(e, { email, name, role, phone: '0990000000' });
    await ponerEjemplo(e);
    if (DEMO) ponerDemo();

    process.env.VITE_API_URL = `${T.GW}/api`;
    const raiz = path.join(T.RAIZ, 'frontend');
    const { createServer } = await import(pathToFileURL(path.join(raiz, 'node_modules/vite/dist/node/index.js')).href);
    vite = await createServer({ root: raiz, cacheDir: path.join(raiz, 'node_modules/.vite-pruebas'), server: { port: 4173, strictPort: true, host: 'localhost' } });
    await vite.listen();

    http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/fin') { res.end('cerrando'); fin(); return; }
      if (req.method === 'POST' && req.url === '/google') { // perfil que devolverá el Google simulado
        let texto = '';
        req.on('data', (d) => { texto += d; });
        req.on('end', () => { T.google.perfil = { email_verified: true, ...JSON.parse(texto) }; res.end('ok'); });
        return;
      }
      res.statusCode = 404; res.end();
    }).listen(CONTROL, '127.0.0.1');

    console.log(`App: ${T.FRONTEND}  API: ${T.GW}  Bases: ${T.BD}_*\nCorreos: ${e.correos}\nRegistro: ${REGISTRO}\nContraseña de todas las cuentas: ${T.CLAVE}\n${CUENTAS.map((c) => c[0]).join('  ')}`);
  } catch (err) { console.error(err); await fin(); }
  process.on('SIGINT', fin);
})().catch((err) => { console.error(err.message); process.exit(1); });
