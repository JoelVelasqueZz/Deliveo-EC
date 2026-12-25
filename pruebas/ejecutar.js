// Uso:  node pruebas/ejecutar.js                       -> prueba el codigo actual
//       node pruebas/ejecutar.js --solo=3,5a           -> solo esas pruebas
// Reparte las pruebas en lotes simultaneos; cada lote tiene sus bases y sus puertos.
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const { fork } = require('child_process');

const args = process.argv.slice(2);
const solo = args.find((a) => a.startsWith('--solo='))?.slice(7).split(',');
const LOTES = [['M1'], ['M2', 'M3'], ['S1', 'S6', 'S7', 'S8', 'S9'], ['S2', 'S3', 'S4', 'S5'], ['P', 'F'], ['1', '2', '4', '7'], ['8'], ['3', '5'], ['6', '9'], ['R'], ['D1', 'D3', 'D4', 'D5'], ['D2', 'D6', 'D7', 'D8', 'D9'], ['E']];
// Cada lote abre unas 15 conexiones y PostgreSQL suele admitir 100 en total: no caben todos a la vez.
const A_LA_VEZ = 4;

async function lote() {
  const T = require('./entorno');
  const { ataques } = require('./ataques');
  const { permisos, flujos } = require('./flujos');
  const { servicios } = require('./servicios');
  const { restaurantes } = require('./restaurantes');
  const { pedidos } = require('./pedido-completo');
  const { plataforma } = require('./plataforma');
  const { demostracion } = require('./demostracion');
  const mios = process.env.PRUEBAS_IDS.split(',');
  const toca = ([id]) => mios.some((m) => id.startsWith(m)) && (!solo || solo.some((s) => id.startsWith(s)));
  const listas = [[ataques.filter(toca), false], [permisos.filter(toca), true], [flujos.filter(toca), true], [servicios.filter(toca), true], [restaurantes.filter(toca), true], [pedidos.filter(toca), true], [plataforma.filter(toca), true], [demostracion.filter(toca), true]];
  if (!listas.some(([l]) => l.length)) return process.send({ salida: [], mal: 0 });
  const e = await T.levantar({ backend: path.join(T.RAIZ, 'backend'), secreto: crypto.randomBytes(48).toString('hex') });
  const salida = []; let mal = 0; let sinProbar = 0;
  try {
    for (const [lista, esperado] of listas) for (const [id, nombre, fn] of lista) {
      try {
        const [logrado, detalle] = await fn(e);
        if (logrado !== esperado) mal++;
        const estado = esperado ? (logrado ? 'FUNCIONA ' : 'FALLA    ') : (logrado ? 'LOGRADO  ' : 'RECHAZADO');
        salida.push([id, `${estado} ${id.padEnd(4)} ${nombre}  [${detalle}]`]);
      } catch (err) {
        if (err.sinProbar) { sinProbar++; salida.push([id, `SIN PROBAR ${id.padEnd(3)} ${nombre}  [${err.message}]`]); continue; }
        mal++; if (process.env.PRUEBAS_VER) console.error(id, e.registro.filter((l) => /rror/.test(l)).slice(-8).join('')); salida.push([id, `ERROR     ${id.padEnd(4)} ${nombre}  [${err.message}]`]); }
    }
  } finally { await e.cerrar(); }
  process.send({ salida, mal, sinProbar });
}

const libre = (puerto) => new Promise((ok) => {
  const s = net.createServer().once('error', () => ok(false));
  s.listen(puerto, '127.0.0.1', () => s.close(() => ok(true)));
});
/** Un tramo de puertos libre para cada lote: otro programa puede tener ocupado alguno. */
async function tramos(cuantos) {
  const hallados = [];
  for (let p = 4100; hallados.length < cuantos && p < 9000; p += 100) {
    const usados = [0, 50, 60].flatMap((x) => [0, 1, 2, 3, 4].map((y) => p + x + y)).concat(p + 90);
    if ((await Promise.all(usados.map(libre))).every(Boolean)) hallados.push(p);
  }
  if (hallados.length < cuantos) throw new Error('No hay puertos libres para las pruebas');
  return hallados;
}

async function principal() {
  const inicio = Date.now();
  const puertos = await tramos(LOTES.length);
  const probar = (ids, n) => new Promise((ok) => {
    let res = null;
    const h = fork(__filename, args, { env: { ...process.env, PRUEBAS_LOTE: String(n), PRUEBAS_PUERTO: String(puertos[n]), PRUEBAS_IDS: ids.join(',') } });
    h.on('message', (m) => { res = m; });
    h.on('exit', () => ok(res || { salida: [[ids[0], `ERROR     el lote ${ids} no termino`]], mal: 1 }));
  });
  const partes = []; const cola = [...LOTES.entries()];
  await Promise.all(Array.from({ length: A_LA_VEZ }, async () => {
    while (cola.length) { const [n, ids] = cola.shift(); partes.push(await probar(ids, n)); }
  }));
  const titulo = { P: 'PERMISOS DE CADA RUTA', F: 'FLUJOS NORMALES', S: 'UNA BASE POR SERVICIO', R: 'VARIOS RESTAURANTES', D: 'EL PEDIDO ENTRE LOS CUATRO ROLES', E: 'PLATAFORMA Y DESPUES DE LA ENTREGA', M: 'DATOS DE DEMOSTRACION' };
  let anterior;
  for (const [id, linea] of partes.flatMap((p) => p.salida).sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }))) {
    const t = titulo[id[0]] || 'ATAQUES';
    if (t !== anterior) console.log(`\n== ${t} ==`);
    anterior = t; console.log(linea);
  }
  const mal = partes.reduce((n, p) => n + p.mal, 0);
  const sinProbar = partes.reduce((n, p) => n + (p.sinProbar || 0), 0);
  if (sinProbar) console.log(`\n${sinProbar} SIN PROBAR`);
  console.log(`\n${mal === 0 ? 'TODO BIEN' : mal + ' PROBLEMA(S)'}`, `(${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(mal === 0 ? 0 : 1);
}

(process.env.PRUEBAS_IDS ? lote().then(() => process.disconnect()) : principal()).catch((err) => { console.error(err.message); process.exit(2); });
