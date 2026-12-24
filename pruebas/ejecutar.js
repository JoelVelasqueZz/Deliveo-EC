// Uso:  node pruebas/ejecutar.js                       -> prueba el codigo actual
//       node pruebas/ejecutar.js --solo=3,5a           -> solo esas pruebas
//       node pruebas/ejecutar.js --antes C:/ruta/backend-antiguo   -> prueba otra copia del backend
//       (si esa copia es posterior a la sesión 1, añadir --secreto-nuevo)
// Reparte las pruebas en lotes simultaneos; cada lote tiene su base y sus puertos.
const path = require('path');
const crypto = require('crypto');
const { fork } = require('child_process');

const args = process.argv.slice(2);
const iAntes = args.indexOf('--antes');
const antes = iAntes > -1 ? path.resolve(args[iAntes + 1]) : null;
const solo = args.find((a) => a.startsWith('--solo='))?.slice(7).split(',');
const LOTES = [['1', '2', '4', '7'], ['3', '5'], ['6', '9'], ['8'], ['P', 'F']];

async function lote() {
  const T = require('./entorno');
  const { ataques } = require('./ataques');
  const { permisos, flujos } = antes ? { permisos: [], flujos: [] } : require('./flujos');
  const mios = process.env.PRUEBAS_IDS.split(',');
  const toca = ([id]) => mios.some((m) => id.startsWith(m)) && (!solo || solo.some((s) => id.startsWith(s)));
  const listas = [[ataques.filter(toca), false], [permisos.filter(toca), true], [flujos.filter(toca), true]];
  if (!listas.some(([l]) => l.length)) return process.send({ salida: [], mal: 0 });
  // El codigo antiguo se prueba con el secreto que tenian los .env (el publicado en GitHub).
  const e = await T.levantar({ backend: antes || path.join(T.RAIZ, 'backend'), secreto: antes && !args.includes('--secreto-nuevo') ? T.SECRETO_PUBLICADO : crypto.randomBytes(48).toString('hex') });
  const salida = []; let mal = 0;
  try {
    for (const [lista, esperado] of listas) for (const [id, nombre, fn] of lista) {
      try {
        const [logrado, detalle] = await fn(e);
        if (logrado !== esperado) mal++;
        const estado = esperado ? (logrado ? 'FUNCIONA ' : 'FALLA    ') : (logrado ? 'LOGRADO  ' : 'RECHAZADO');
        salida.push([id, `${estado} ${id.padEnd(4)} ${nombre}  [${detalle}]`]);
      } catch (err) { mal++; salida.push([id, `ERROR     ${id.padEnd(4)} ${nombre}  [${err.message}]`]); }
    }
  } finally { await e.cerrar(); }
  process.send({ salida, mal });
}

async function principal() {
  const inicio = Date.now();
  const partes = await Promise.all(LOTES.map((ids, n) => new Promise((ok) => {
    let res = null;
    const h = fork(__filename, args, { env: { ...process.env, PRUEBAS_LOTE: String(n), PRUEBAS_IDS: ids.join(',') } });
    h.on('message', (m) => { res = m; });
    h.on('exit', () => ok(res || { salida: [[ids[0], `ERROR     el lote ${ids} no termino`]], mal: 1 }));
  })));
  const titulo = { P: 'PERMISOS DE CADA RUTA', F: 'FLUJOS NORMALES' };
  let anterior;
  for (const [id, linea] of partes.flatMap((p) => p.salida).sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }))) {
    const t = titulo[id[0]] || `ATAQUES contra ${antes ? 'el codigo antiguo' : 'el codigo actual'}`;
    if (t !== anterior) console.log(`\n== ${t} ==`);
    anterior = t; console.log(linea);
  }
  const mal = partes.reduce((n, p) => n + p.mal, 0);
  console.log(antes ? `\n${mal} ataques logrados o con error` : `\n${mal === 0 ? 'TODO BIEN' : mal + ' PROBLEMA(S)'}`, `(${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(antes || mal === 0 ? 0 : 1);
}

(process.env.PRUEBAS_IDS ? lote().then(() => process.disconnect()) : principal()).catch((err) => { console.error(err.message); process.exit(2); });
