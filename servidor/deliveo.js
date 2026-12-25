// Deliveo EC en el wifi de casa. Uso: node servidor/deliveo.js iniciar | detener
// Lo abren iniciar-deliveo.bat y detener-deliveo.bat.
//
// A la red solo salen el gateway (3000) y la web (5173). Los cuatro microservicios escuchan en 127.0.0.1 y PostgreSQL no se toca.
// La web va compilada y pasa ella misma las peticiones al gateway, así que sirve con cualquier IP.
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const RAIZ = path.resolve(__dirname, '..');
const WEB = path.join(RAIZ, 'frontend');
const REGISTROS = path.join(__dirname, 'registros');
const SERVICIOS = [['ms0-api-gateway', 3000], ['ms1-autenticacion', 3001], ['ms2-menu', 3002], ['ms3-pedidos', 3003], ['ms4-pagos', 3004]];
const PUERTO_WEB = 5173;
// Por aquí detener-deliveo.bat habla con el que está encendido. No es un puerto: la red no lo ve.
const CANAL = `\\\\.\\pipe\\deliveo-ec-${crypto.createHash('sha256').update(RAIZ.toLowerCase()).digest('hex').slice(0, 16)}`;

const pausa = (ms) => new Promise((listo) => { setTimeout(listo, ms); });
class Aviso extends Error {}

const responde = (destino) => new Promise((listo) => {
  const s = net.connect({ timeout: 2000, ...destino });
  const fin = (si) => { s.destroy(); listo(si); };
  s.once('connect', () => fin(true)).once('error', () => fin(false)).once('timeout', () => fin(false));
});
const ocupado = async (puerto) => (await responde({ host: '127.0.0.1', port: puerto })) || responde({ host: '::1', port: puerto });

/** Manda una orden al que está encendido. Devuelve lo que contesta, o null si no hay ninguno. */
const ordenar = (orden) => new Promise((listo) => {
  let texto = '';
  net.connect(CANAL).setEncoding('utf8').on('connect', function enviar() { this.write(orden); })
    .on('data', (d) => { texto += d; }).on('error', () => listo(null)).on('close', () => listo(texto));
});

/** Las redes con salida a internet: así no se confunde el wifi con las de WSL, Docker o VMware. */
function redes() {
  const orden = 'Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetProfile } | ForEach-Object { "$($_.IPv4Address[0].IPAddress)|$($_.NetProfile.NetworkCategory)|$($_.InterfaceAlias)" }';
  const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${orden}`], { encoding: 'utf8', timeout: 30000, windowsHide: true });
  return (r.stdout || '').split(/\r?\n/).filter(Boolean).map((l) => l.split('|')).map(([ip, tipo, nombre]) => ({ ip, privada: tipo !== 'Public', nombre }));
}

function elegirRed(permitirPublica) {
  const todas = redes();
  if (todas.length === 0) throw new Aviso('No encuentro ninguna red. Conéctate al wifi y vuelve a intentarlo.');
  const red = todas.find((r) => r.privada) ?? (permitirPublica ? todas[0] : null);
  if (red) return red;
  throw new Aviso(`Windows trata la red "${todas[0].nombre}" como pública, así que no la abro: en un wifi público, cualquiera podría entrar.
Si es el wifi de tu casa, márcalo como privado y vuelve a abrir este archivo:
  Configuración > Red e Internet > Wi-Fi > Propiedades > Tipo de perfil de red > Red privada`);
}

async function comprobarAntes() {
  for (const carpeta of [...SERVICIOS.map(([s]) => path.join(RAIZ, 'backend', s)), WEB]) {
    if (!fs.existsSync(path.join(carpeta, 'node_modules'))) throw new Aviso(`Falta instalar ${path.relative(RAIZ, carpeta)}: entra en esa carpeta y ejecuta npm ci.`);
    if (carpeta !== WEB && !fs.existsSync(path.join(carpeta, '.env'))) throw new Aviso(`Falta ${path.relative(RAIZ, carpeta)}\\.env. El README explica cómo crearlo.`);
  }
  const puertos = [...SERVICIOS.map(([, p]) => p), PUERTO_WEB];
  const enUso = (await Promise.all(puertos.map(async (p) => (await ocupado(p) ? p : null)))).filter(Boolean);
  if (enUso.length > 0) throw new Aviso(`Ya hay algo usando ${enUso.length > 1 ? 'los puertos' : 'el puerto'} ${enUso.join(', ')}. Si encendiste Deliveo en otra terminal, ciérrala y vuelve a intentarlo.`);
  const url = /^\s*DATABASE_URL=(.+)$/m.exec(fs.readFileSync(path.join(RAIZ, 'backend/ms1-autenticacion/.env'), 'utf8'))?.[1].trim();
  const base = url && URL.canParse(url) ? new URL(url) : null;
  if (base && !(await responde({ host: base.hostname, port: Number(base.port || 5432) }))) throw new Aviso('PostgreSQL no responde. Enciéndelo en Servicios de Windows y vuelve a intentarlo.');
}

async function iniciar(opciones) {
  const encendido = await ordenar('estado');
  if (encendido !== null) throw new Aviso(`Deliveo ya está encendido en otra ventana.\n${encendido}`);

  const red = elegirRed(opciones.includes('--red-publica'));
  await comprobarAntes();

  const direccion = `http://${red.ip}:${PUERTO_WEB}`;
  const resumen = `
  Desde un celular o una computadora de este wifi:

     Web:                    ${direccion}
     Servidor en las apps:   ${red.ip}
`;
  const entorno = { ...process.env };
  const hijos = [];
  let web;
  let cerrando = false;
  const apagar = async (codigo) => {
    if (cerrando) return;
    cerrando = true;
    await Promise.all(hijos.map((h) => (h.exitCode !== null || h.signalCode ? null : new Promise((listo) => { h.once('exit', listo); h.kill(); }))));
    await Promise.race([web?.close(), pausa(1500)]);
    setTimeout(() => process.exit(codigo), 100); // da tiempo a que detener-deliveo.bat reciba la respuesta
  };
  for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(senal, () => apagar(0));

  net.createServer((c) => {
    c.on('error', () => {}).on('data', async (orden) => {
      if (`${orden}` === 'fin') { console.log('\nApagando...'); await apagar(0); }
      c.end(`${orden}` === 'estado' ? resumen : 'ok');
    });
  }).on('error', (e) => { console.error(e.message); process.exit(1); }).listen(CANAL);

  try {
    console.log('Preparando la web...');
    process.env.VITE_API_URL = '/api';
    const vite = await import(pathToFileURL(path.join(WEB, 'node_modules/vite/dist/node/index.js')).href);
    const comun = { root: WEB, logLevel: 'error', build: { outDir: 'node_modules/.web-wifi', emptyOutDir: true } };
    await vite.build(comun);

    console.log('Encendiendo los servicios...');
    fs.mkdirSync(REGISTROS, { recursive: true });
    for (const [nombre, puerto] of SERVICIOS) {
      const archivo = path.join(REGISTROS, `${nombre}.log`);
      const salida = fs.openSync(archivo, 'w');
      const esGateway = nombre === 'ms0-api-gateway';
      const hijo = spawn(process.execPath, ['src/index.js'], {
        cwd: path.join(RAIZ, 'backend', nombre),
        stdio: ['ignore', salida, salida],
        // Lo que va aquí manda sobre el .env. La web habla con el gateway desde esta computadora: se confía en la IP que ella diga
        env: { ...entorno, PORT: String(puerto), HOST: esGateway ? '0.0.0.0' : '127.0.0.1', FRONTEND_URL: direccion, ...(esGateway && { TRUST_PROXY: 'loopback' }) },
      });
      fs.closeSync(salida);
      hijo.on('exit', () => {
        if (cerrando) return;
        console.error(`\n${nombre} se detuvo. Lo último que dijo:\n\n${fs.readFileSync(archivo, 'utf8').trim().split('\n').slice(-12).join('\n')}\n`);
        apagar(1);
      });
      hijos.push(hijo);
    }
    const limite = Date.now() + 40000;
    for (const [nombre, puerto] of SERVICIOS) {
      while (!cerrando && !(await fetch(`http://127.0.0.1:${puerto}/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false))) {
        if (Date.now() > limite) throw new Aviso(`${nombre} no responde. Mira servidor\\registros\\${nombre}.log`);
        await pausa(300);
      }
    }
    if (cerrando) return undefined;
    web = await vite.preview({
      ...comun,
      preview: { host: '0.0.0.0', port: PUERTO_WEB, strictPort: true, proxy: { '/api': { target: `http://127.0.0.1:${SERVICIOS[0][1]}`, xfwd: true } } },
    });
  } catch (error) {
    console.error(error instanceof Aviso ? error.message : error);
    return apagar(1);
  }

  console.log(`\n  Deliveo está encendido.\n${resumen}
  Deja esta ventana abierta. Para apagarlo, ciérrala o abre detener-deliveo.bat.
  Si la computadora se suspende, Deliveo se queda sin responder.\n`);

  const vigilar = setInterval(() => {
    if (Object.values(os.networkInterfaces()).flat().some((i) => i.address === red.ip)) return;
    clearInterval(vigilar);
    console.log(`  Tu computadora ya no tiene la dirección ${red.ip}. Apaga Deliveo y vuelve a encenderlo para ver la nueva.\n`);
  }, 15000);
  return undefined;
}

async function detener() {
  if (await ordenar('fin') === null) return console.log('No hay nada encendido con iniciar-deliveo.bat. No apagué nada.');
  return console.log('Deliveo está apagado.');
}

const [accion, ...opciones] = process.argv.slice(2);
const acciones = { iniciar, detener };
if (!acciones[accion]) { console.error('Uso: node servidor/deliveo.js iniciar | detener'); process.exit(1); }
acciones[accion](opciones).catch((error) => { console.error(error instanceof Aviso ? error.message : error); process.exitCode = 1; });
