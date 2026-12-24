// Uso:  node pruebas/navegador.js    -> levanta la app entera para probarla a mano en http://localhost:4173
//       curl -X POST http://127.0.0.1:5095/fin    -> la cierra y borra las bases temporales
// Usa bases temporales con una copia del catálogo (categorías, productos, extras y cupones).
// No copia usuarios, pedidos ni ningún otro dato personal, y no envía correos: los deja en una carpeta.
process.env.PRUEBAS_LOTE = '9';
const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const T = require('./entorno');

const CONTROL = 5095;
const REGISTRO = path.join(__dirname, 'navegador.log');
const CUENTAS = [
  ['cliente@prueba.test', 'Carla Cliente', 'customer'], ['otro@prueba.test', 'Óscar Otro', 'customer'], ['admin@prueba.test', 'Ana Admin', 'admin'],
  ['repartidor@prueba.test', 'Rafa Reparto', 'delivery'], ['repartidor2@prueba.test', 'Rita Reparto', 'delivery'],
];

async function copiarCatalogo(e) {
  for (const [parte, tablas] of [['menu', ['categories', 'products', 'product_extras']], ['pedidos', ['coupons']]]) {
    const real = await T.BASES.conectar(T.BASES.urlDeParte(parte), { soloLectura: true });
    for (const tabla of tablas) {
      const { rows } = await real.query(`SELECT * FROM ${tabla}`);
      for (const fila of rows) {
        if ('restaurant_id' in fila) fila.restaurant_id = e.restaurante;
        if (tabla === 'coupons') fila.current_uses = 0;
        const columnas = Object.keys(fila);
        await e.pool.query(`INSERT INTO ${tabla} (${columnas.join(',')}) VALUES (${columnas.map((_, i) => `$${i + 1}`).join(',')})`, Object.values(fila));
      }
    }
    await real.end();
  }
}

(async () => {
  const e = await T.levantar({ backend: path.join(T.RAIZ, 'backend'), secreto: crypto.randomBytes(48).toString('hex') });
  let vite;
  const fin = async () => { await vite?.close(); await e.cerrar(); process.exit(0); };
  try {
    // Los servicios escriben en e.registro; aquí se vuelca a un archivo para poder leerlo.
    fs.writeFileSync(REGISTRO, e.registro.join(''));
    e.registro.push = (...lineas) => { fs.appendFileSync(REGISTRO, lineas.join('')); return lineas.length; };
    await copiarCatalogo(e);
    for (const [email, name, role] of CUENTAS) await T.crearUsuario(e, { email, name, role, phone: '0990000000' });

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
