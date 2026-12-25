// Maneja un Edge o Chrome sin ventana para recorrer la app y guardar capturas, sin instalar nada.
// Habla con el navegador por su protocolo de depuración (CDP) con el WebSocket que ya trae Node.
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const PROGRAMAS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** Un puerto libre por encima de los que fetch no acepta (el último es 10080): Windows puede repartirlos desde el 1024. */
async function puertoLibre() {
  for (;;) {
    const puerto = await new Promise((ok, mal) => { const s = net.createServer().once('error', mal); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
    if (puerto > 10080) return puerto;
  }
}

/** Se ejecuta en la página: busca el elemento visible más pequeño con ese texto, o el campo de esa etiqueta. */
const BUSCAR = `(que, tipo) => {
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const limpio = (t) => (t || '').replace(/\\s+/g, ' ').trim();
  if (/^[.#\\[]/.test(que)) return [...document.querySelectorAll(que)].find(visible);
  if (tipo === 'campo') {
    const etiqueta = [...document.querySelectorAll('label')].filter(visible).find((l) => limpio(l.textContent).includes(que));
    return (etiqueta && (etiqueta.control || etiqueta.parentElement.querySelector('input,select,textarea')))
      || [...document.querySelectorAll('input,select,textarea')].filter(visible).find((c) => (c.placeholder || '').includes(que) || (c.getAttribute('aria-label') || '').includes(que));
  }
  const todos = [...document.querySelectorAll(tipo === 'boton' ? 'button,a,summary,label,[role=button]' : 'body *')].filter(visible);
  const texto = (el) => limpio(el.innerText || el.getAttribute('aria-label') || el.title);
  const con = todos.filter((el) => texto(el).includes(que) || (el.title || '').includes(que) || (el.getAttribute('aria-label') || '').includes(que));
  return con.find((el) => texto(el) === que) || con.sort((a, b) => texto(a).length - texto(b).length)[0];
}`;

/** Abre un navegador vacío. ancho y alto son los de la pantalla: 1280 y 375 son los que se revisan. */
async function abrir({ base, ancho = 1280, alto = 900, carpeta } = {}) {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'deliveo-navegador-'));
  const programa = PROGRAMAS.find((p) => fs.existsSync(p));
  if (!programa) throw new Error('No se encontró Edge ni Chrome');
  const puerto = await puertoLibre();
  const proceso = spawn(programa, ['--headless=new', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--no-first-run', '--disable-extensions', '--mute-audio', '--disable-gpu', '--disable-background-networking', '--disable-sync', '--disable-component-update',
    '--autoplay-policy=no-user-gesture-required', `--window-size=${ancho},${alto}`, 'about:blank'], { stdio: 'ignore' });
  const archivo = path.join(perfil, 'DevToolsActivePort');
  for (let i = 0; !fs.existsSync(archivo) && i < 100; i++) await pausa(100);
  await pausa(100);
  const [{ webSocketDebuggerUrl }] = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).filter((t) => t.type === 'page');
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });

  let n = 0; const esperas = new Map(); const errores = []; const dialogos = [];
  const cdp = (method, params = {}) => new Promise((ok, mal) => { const id = ++n; esperas.set(id, [ok, mal]); ws.send(JSON.stringify({ id, method, params })); });
  // Si el navegador se cierra solo, lo que se esperaba de él falla en vez de quedarse esperando
  ws.onclose = () => { for (const [, mal] of esperas.values()) mal(new Error('el navegador se cerró')); esperas.clear(); };
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const [ok, mal] = esperas.get(m.id); esperas.delete(m.id); if (m.error) mal(new Error(m.error.message)); else ok(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Page.javascriptDialogOpening') { dialogos.push(m.params.message); cdp('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); }
  };
  await Promise.all(['Page.enable', 'Runtime.enable', 'DOM.enable'].map((m) => cdp(m)));
  await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 768 });

  const evaluar = async (codigo) => {
    const r = await cdp('Runtime.evaluate', { expression: codigo, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const texto = () => evaluar('document.body.innerText');
  const pagina = {
    cdp, evaluar, texto, errores, dialogos,
    /** Espera a que aparezca un texto (o a que se vaya). */
    async esperar(que, { segundos = 10, noEsta = false } = {}) {
      const hasta = Date.now() + segundos * 1000;
      for (;;) {
        const esta = /^[.#[]/.test(que) ? await evaluar(`!!document.querySelector(${JSON.stringify(que)})`) : (await texto()).toLowerCase().includes(que.toLowerCase());
        if (esta !== noEsta) return pagina;
        if (Date.now() > hasta) throw new Error(`${noEsta ? 'Sigue' : 'No aparece'} "${que}" en ${await evaluar('location.pathname')}:\n${(await texto()).slice(0, 900)}`);
        await pausa(100);
      }
    },
    async ir(ruta, que) { await cdp('Page.navigate', { url: base + ruta }); await pausa(300); if (que) await pagina.esperar(que); return pagina; },
    async pulsar(que, { segundos = 8 } = {}) {
      const hasta = Date.now() + segundos * 1000;
      for (;;) {
        const hecho = await evaluar(`(() => { const el = (${BUSCAR})(${JSON.stringify(que)}, 'boton'); if (!el || el.disabled) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; })()`);
        if (hecho) { await pausa(150); return pagina; }
        if (Date.now() > hasta) throw new Error(`No se puede pulsar "${que}" en ${await evaluar('location.pathname')}:\n${(await texto()).slice(0, 900)}`);
        await pausa(100);
      }
    },
    /** Escribe en el campo con esa etiqueta, texto de ayuda o selector, como lo haría una persona. */
    async escribir(campo, valor) {
      const hecho = await evaluar(`(() => {
        const el = (${BUSCAR})(${JSON.stringify(campo)}, 'campo'); if (!el) return false;
        const valor = ${JSON.stringify(String(valor))};
        if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked !== (valor === 'true')) el.click(); return true; }
        const proto = el.tagName === 'SELECT' ? HTMLSelectElement : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
        const real = el.tagName === 'SELECT' ? ([...el.options].find((o) => o.value === valor || o.text.includes(valor)) || {}).value : valor;
        if (real === undefined) return false;
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, real);
        el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true;
      })()`);
      if (!hecho) throw new Error(`No hay un campo "${campo}" en ${await evaluar('location.pathname')}`);
      await pausa(80);
      return pagina;
    },
    async archivo(selector, ruta) {
      const { root } = await cdp('DOM.getDocument'); const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector });
      await cdp('DOM.setFileInputFiles', { nodeId, files: [ruta] }); return pagina;
    },
    /** Guarda la página entera. Avisa si algo se sale de la pantalla a lo ancho. */
    async captura(nombre, espera = 700) {
      await pausa(espera); // terminan las animaciones de entrada
      // Las fotos de más abajo se cargan al acercarse: se recorre la página y se espera a todas
      await evaluar(`(async () => { for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 4000); y += 600) { scrollTo(0, y); await new Promise((ok) => setTimeout(ok, 30)); } scrollTo(0, 0); const fin = Date.now() + 3000; while (Date.now() < fin && [...document.images].some((i) => !i.complete && i.getBoundingClientRect().top < 4000)) await new Promise((ok) => setTimeout(ok, 50)); })()`);
      const { alto: total, sobra } = await evaluar(`({ alto: Math.min(document.documentElement.scrollHeight, 4000), sobra: document.documentElement.scrollWidth - Math.min(${ancho}, document.documentElement.clientWidth) })`);
      if (sobra > 1) errores.push(`${nombre}: la página es ${sobra}px más ancha que la pantalla`);
      await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: Math.max(alto, total), deviceScaleFactor: 1, mobile: ancho < 768 });
      const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
      await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 768 });
      fs.mkdirSync(carpeta, { recursive: true });
      fs.writeFileSync(path.join(carpeta, `${nombre}.png`), Buffer.from(data, 'base64'));
      return pagina;
    },
    async entrar(email, clave) {
      await pagina.ir('/login', 'Iniciar'); await pagina.escribir('[type=email]', email); await pagina.escribir('[type=password]', clave);
      await pagina.pulsar('[type=submit]'); await pagina.esperar('¿Olvidaste tu contraseña?', { noEsta: true }); return pagina;
    },
    async cerrar() {
      const fin = new Promise((ok) => { if (proceso.exitCode !== null) ok(); else { proceso.on('exit', ok); setTimeout(ok, 3000); } });
      cdp('Browser.close').catch(() => {});
      await fin; ws.close();
      // El navegador puede tardar en soltar su carpeta temporal. Si no la suelta, se queda: no es motivo para fallar
      try { await fs.promises.rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* queda en la carpeta temporal */ }
    },
  };
  return pagina;
}

module.exports = { abrir, pausa };
