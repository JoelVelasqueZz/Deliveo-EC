// Uso:  node movil/conectar.js             -> el celular usa esta computadora: el backend (3000) y las fotos (5173)
//       node movil/conectar.js --pruebas   -> lo mismo con "node pruebas/navegador.js" (5000 y 4173)
// Se deja abierto: vuelve a conectar el celular si lo desenchufas, y pasa las fotos.
// Las fotos necesitan un puente: Vite escucha solo en la dirección IPv6 de localhost y adb solo busca en la IPv4.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const PRUEBAS = process.argv.includes('--pruebas');
const BACKEND = PRUEBAS ? 5000 : 3000;
const WEB = PRUEBAS ? 4173 : 5173;
const PUENTE = 15173;

const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'), 'C:\\Android\\Sdk'];
const nombre = process.platform === 'win32' ? 'adb.exe' : 'adb';
const adb = sdk.filter(Boolean).map((c) => path.join(c, 'platform-tools', nombre)).find((r) => fs.existsSync(r)) ?? 'adb';
const pedir = (...a) => spawnSync(adb, a, { encoding: 'utf8', timeout: 20000, windowsHide: true });

const seConecta = (puerto) => new Promise((listo) => {
  const s = net.connect({ host: 'localhost', port: puerto, timeout: 3000 });
  const fin = (si) => { s.destroy(); listo(si); };
  s.once('connect', () => fin(true)).once('error', () => fin(false)).once('timeout', () => fin(false));
});

const puente = net.createServer((celular) => {
  const web = net.connect({ host: 'localhost', port: WEB });
  const cerrar = () => { celular.destroy(); web.destroy(); };
  celular.on('error', cerrar).on('close', cerrar);
  web.on('error', cerrar).on('close', cerrar);
  celular.pipe(web).pipe(celular);
});

let antes = null;
function revisar() {
  const r = pedir('devices');
  if (r.error?.code === 'ENOENT') {
    console.error('No encuentro adb. Está en la carpeta platform-tools del SDK de Android: ponla en el PATH o define ANDROID_HOME.');
    process.exit(1);
  }
  if (r.error || r.status !== 0) return; // adb tarda o se está reiniciando: se prueba otra vez en unos segundos
  const equipos = r.stdout.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((l) => l.length === 2);
  const estado = JSON.stringify(equipos);
  // Al desconectarlo, el celular olvida el camino: se comprueba cada vez
  const listos = equipos.filter(([, e]) => e === 'device').map(([id]) => {
    const hay = pedir('-s', id, 'reverse', '--list').stdout ?? '';
    const falta = [[3000, BACKEND], [5173, PUENTE]].filter(([a, b]) => !hay.includes(`tcp:${a} tcp:${b}`));
    return [id, falta.every(([a, b]) => pedir('-s', id, 'reverse', `tcp:${a}`, `tcp:${b}`).status === 0), falta.length > 0];
  });
  if (estado === antes && !listos.some(([, , nuevo]) => nuevo)) return;
  antes = estado;
  if (equipos.length === 0) console.log('Esperando un celular. Conéctalo con el cable y activa la depuración por USB.');
  if (equipos.some(([, e]) => e === 'unauthorized')) console.log('Mira la pantalla del celular y acepta la depuración desde esta computadora.');
  for (const [id, bien] of listos) console.log(bien ? `${id}: listo. Ya puedes abrir la app.` : `${id}: no se pudo conectar. Desenchúfalo y vuelve a enchufarlo.`);
}

(async () => {
  if (!(await seConecta(BACKEND))) console.log(`Aviso: el backend no responde en el puerto ${BACKEND}. Enciéndelo y sigue: no hace falta repetir esto.`);
  if (!(await seConecta(WEB))) console.log(`Aviso: la web no responde en el puerto ${WEB}. Sin ella, las fotos salen como dibujos.`);
  puente.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? 'Ya está abierto en otra terminal.' : e.message); process.exit(1); });
  puente.listen(PUENTE, '127.0.0.1', () => {
    revisar();
    setInterval(revisar, 4000);
  });
})();
