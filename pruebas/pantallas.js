// Uso:  node pruebas/navegador.js                                 -> en otra terminal: la app de pruebas
//       node pruebas/pantallas.js [carpeta] [--ancho=1280,375] [--solo=carrito,perfil]
// Abre todas las pantallas de los cuatro roles y avisa de lo que no se lee (contraste AA), de lo que no tiene nombre para
// un lector de pantalla, de lo que se sale a lo ancho y de los errores de consola. Con carpeta, guarda una captura de cada una.
// La primera vez crea pedidos en todos los estados con la cuenta otro@prueba.test.
const fs = require('fs');
const path = require('path');
const { abrir, pausa } = require('./control-navegador');

const args = process.argv.slice(2);
const opcion = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3).split(',');
const base = process.env.BASE || 'http://localhost:4173';
const api = `${process.env.API || 'http://127.0.0.1:5000'}/api`;
const dominio = process.env.DOMINIO || 'prueba.test';
const clave = process.env.CLAVE || 'Clave-De-Prueba-1';
const carpeta = args.find((a) => !a.startsWith('--'));
const anchos = (opcion('ancho') || ['1280', '375']).map(Number);
const solo = opcion('solo');
const quieto = args.includes('--quieto'); // con movimiento reducido
const AXE = process.env.AXE || path.join(__dirname, '../frontend/node_modules/axe-core/axe.min.js');
const REGLAS = ['color-contrast', 'button-name', 'link-name', 'image-alt', 'label', 'select-name', 'aria-dialog-name', 'html-has-lang', 'document-title', 'duplicate-id-aria', 'nested-interactive'];
const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function pedir(token, metodo, ruta, cuerpo, archivo) {
  const r = await fetch(api + ruta, {
    method: metodo, headers: { 'Content-Type': archivo ? 'image/png' : 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: archivo || (cuerpo && JSON.stringify(cuerpo)),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(datos)}`);
  return datos;
}
const entrar = async (cuenta) => {
  const { accessToken } = await pedir(null, 'POST', '/auth/login', { email: `${cuenta}@${dominio}`, password: clave });
  return (metodo, ruta, cuerpo, archivo) => pedir(accessToken, metodo, ruta, cuerpo, archivo);
};

/** Si hay dos ejecuciones a la vez (una por ancho), solo una crea los pedidos y la otra espera y usa los mismos. */
async function porTurno(tarea) {
  const turno = path.join(require('os').tmpdir(), 'deliveo-pantallas.turno');
  for (;;) {
    try { fs.closeSync(fs.openSync(turno, 'wx')); break; } catch (error) { if (error.code !== 'EEXIST') throw error; }
    // Un turno de hace más de dos minutos es de una ejecución que se cortó
    const desde = fs.statSync(turno, { throwIfNoEntry: false })?.mtimeMs;
    if (desde && Date.now() - desde > 120000) fs.rmSync(turno, { force: true });
    await pausa(300);
  }
  try { return await tarea(); } finally { fs.rmSync(turno, { force: true }); }
}

/** Un pedido en cada estado. Devuelve el identificador de cada uno. */
async function preparar() {
  const [cliente, local, reparto, admin] = await Promise.all(['otro', 'la-esquina-naranja', 'repartidor2', 'admin'].map(entrar));
  const { restaurants } = await pedir(null, 'GET', '/menu/restaurants');
  const naranja = restaurants.find((r) => r.name === 'La Esquina Naranja');
  const { categories } = await pedir(null, 'GET', `/menu/restaurants/${naranja.id}`);
  const productos = categories.flatMap((c) => c.products);
  const guardado = path.join(require('os').tmpdir(), 'deliveo-pantallas.json');
  const previo = fs.existsSync(guardado) && JSON.parse(fs.readFileSync(guardado, 'utf8'));
  if (previo && previo.restaurante === naranja.id) return previo;

  const direccion = { street: 'Av. Inventada 742, edificio Los Ceibos, piso 3', city: 'Guayaquil', reference: 'Frente al parque' };
  const nuevo = async (indices, extra = {}) => (await cliente('POST', '/orders', {
    items: indices.map((i, n) => ({ product_id: productos[i % productos.length].id, quantity: n ? 1 : 2 })), payment_method: 'cash', delivery_address: direccion, ...extra,
  })).order.id;
  const pagar = (id) => cliente('POST', '/payments', { order_id: id, payment_method: 'card', last_four: '4242' });
  const aceptar = (id) => local('POST', `/restaurant/orders/${id}/accept`, { prep_minutes: 20 });
  const listo = async (id) => { await aceptar(id); await local('POST', `/restaurant/orders/${id}/ready`); };
  const enCamino = async (id) => { await listo(id); await reparto('POST', `/delivery/accept-order/${id}`); await reparto('PATCH', `/delivery/mark-delivering/${id}`, {}); };
  const entregar = async (id) => {
    await enCamino(id);
    const { order } = await cliente('GET', `/orders/${id}`);
    await reparto('PATCH', `/delivery/confirm-delivery/${id}`, { pin: order.delivery_pin });
  };
  const ids = { restaurante: naranja.id, producto: productos.find((p) => p.has_extras)?.id || productos[0].id };
  await cliente('POST', '/addresses', { street: direccion.street, city: direccion.city, reference: direccion.reference, label: 'Casa' }).catch((e) => console.log(e.message));
  for (const p of productos.slice(0, 3)) await cliente('POST', `/favorites/${p.id}`);
  ids.resenado = await nuevo([0, 5]); await entregar(ids.resenado);
  await cliente('POST', `/orders/${ids.resenado}/review`, { restaurant_rating: 5, courier_rating: 5, comment: 'Llegó caliente y la salsa estaba buenísima.', products: [{ product_id: productos[0].id, rating: 5 }] });
  const { reviews } = await local('GET', '/restaurant/reviews');
  await local('POST', `/restaurant/reviews/${reviews[0].id}/reply`, { reply: '¡Gracias por pedir con nosotros!' });
  ids.reclamo = await nuevo([2, 7], { tip: 1.5 }); await entregar(ids.reclamo);
  await cliente('POST', `/orders/${ids.reclamo}/issue`, { type: 'missing', description: 'Faltó una de las bebidas del pedido.' });
  await cliente('PUT', `/orders/${ids.reclamo}/issue/photo`, null, FOTO);
  ids.entregado = await nuevo([3, 8, 11], { payment_method: 'card', tip: 2 }); await pagar(ids.entregado); await entregar(ids.entregado);
  ids.cancelado = await nuevo([1], { payment_method: 'card' }); await pagar(ids.cancelado);
  await local('POST', `/restaurant/orders/${ids.cancelado}/reject`, { reason: 'Se nos acabó un ingrediente', comment: '' }).catch(async () => cliente('PATCH', `/orders/${ids.cancelado}/cancel`, { reason: 'Me equivoqué' }));
  ids.transferencia = await nuevo([4], { payment_method: 'transfer' });
  await cliente('PUT', `/orders/${ids.transferencia}/receipt`, null, FOTO);
  const dias = await pedir(null, 'GET', `/menu/restaurants/${naranja.id}/schedule`);
  const hora = (dias.days || dias.options || []).flatMap((d) => d.times || d.slots || [])[6];
  if (hora) ids.programado = await nuevo([6], { scheduled_for: hora.value || hora });
  ids.camino = await nuevo([0, 9]); await enCamino(ids.camino);
  ids.asignado = await nuevo([5]); await listo(ids.asignado); await reparto('POST', `/delivery/accept-order/${ids.asignado}`);
  ids.listo = await nuevo([7, 2]); await listo(ids.listo);
  ids.preparando = await nuevo([10, 0, 3]); await aceptar(ids.preparando);
  ids.nuevo = await nuevo([1, 6], { special_instructions: 'Sin cebolla y con la salsa aparte, por favor' });
  ids.nuevoTarjeta = await nuevo([12], { payment_method: 'card' }); await pagar(ids.nuevoTarjeta);
  await admin('GET', '/admin/orders');
  fs.writeFileSync(guardado, JSON.stringify(ids, null, 2));
  return ids;
}

/** Cada pantalla: nombre, ruta y, si hace falta, lo que hay que hacer antes de mirarla. */
const pantallas = (i) => ({
  nadie: [
    ['inicio', '/'], ['restaurantes', '/menu'], ['entrar', '/login'], ['registro', '/register'], ['olvide', '/forgot-password'], ['restablecer', '/reset-password?token=x'], ['no-existe', '/nada'],
  ],
  otro: [
    ['inicio-cliente', '/'], ['restaurante', `/restaurants/${i.restaurante}`], ['producto', `/product/${i.producto}`],
    ['carrito-vacio', '/cart', 'vacio'], ['carrito', '/cart', 'carrito'], ['pagar', '/checkout'], ['pagar-tarjeta', '/checkout', 'tarjeta'], ['pagar-transferencia', '/checkout', 'transferencia'],
    ['pedidos', '/orders'], ['pedido-nuevo', `/orders/${i.nuevo}`], ['pedido-preparando', `/orders/${i.preparando}`], ['pedido-camino', `/orders/${i.camino}`], ['pedido-entregado', `/orders/${i.entregado}`],
    ['pedido-resenado', `/orders/${i.resenado}`], ['pedido-reclamo', `/orders/${i.reclamo}`], ['pedido-cancelado', `/orders/${i.cancelado}`], ['pedido-transferencia', `/orders/${i.transferencia}`],
    ...(i.programado ? [['pedido-programado', `/orders/${i.programado}`]] : []),
    ['perfil', '/profile'], ['favoritos', '/favorites'], ['promociones', '/promociones'], ['avisos', '/notifications'],
  ],
  'la-esquina-naranja': [['r-pedidos', '/restaurant/orders'], ['r-menu', '/restaurant/menu'], ['r-ventas', '/restaurant/sales'], ['r-cupones', '/restaurant/coupons'], ['r-resenas', '/restaurant/reviews'], ['r-ajustes', '/restaurant/settings']],
  repartidor2: [['d-disponibles', '/delivery/available-orders'], ['d-entregas', '/delivery/my-deliveries'], ['d-ganancias', '/delivery/earnings']],
  admin: [['a-panel', '/admin/dashboard'], ['a-pedidos', '/admin/orders'], ['a-pedido', `/orders/${i.transferencia}`], ['a-menu', '/admin/menu', 'menuAdmin'], ['a-restaurantes', '/admin/restaurants'], ['a-usuarios', '/admin/users'], ['a-cupones', '/admin/coupons'], ['a-reclamos', '/admin/issues'], ['a-liquidaciones', '/admin/settlements'], ['a-reportes', '/admin/reports'], ['a-reporte-ventas', '/admin/reports', 'reporte']],
});

const antes = {
  async carrito(p, i) {
    await pasar(p, `/restaurants/${i.restaurante}`); await p.pulsar('Agregar'); await pausa(600);
    await pasar(p, '/cart'); await p.esperar('Total a pagar');
  },
  vacio: (p) => p.evaluar("Object.keys(localStorage).filter((k) => k.includes('cart')).forEach((k) => localStorage.removeItem(k)); location.reload()"),
  tarjeta: (p) => p.esperar('.opcion').then(() => p.evaluar("[...document.querySelectorAll('.opcion')].find((x) => x.innerText.includes('Tarjeta')).click()")),
  transferencia: (p) => p.esperar('.opcion').then(() => p.evaluar("[...document.querySelectorAll('.opcion')].find((x) => x.innerText.includes('Transferencia')).click()")),
  menuAdmin: (p) => p.evaluar("(() => { const s = [...document.querySelectorAll('select')][0]; if (!s) return; const v = [...s.options].find((o) => o.text.includes('Naranja'))?.value; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, v); s.dispatchEvent(new Event('change', { bubbles: true })); })()"),
  async reporte(p) { await p.escribir('Tipo', 'restaurants'); await p.pulsar('Generar'); await p.esperar('Queda para la plataforma'); },
};

// Hay contenido y nada sigue cargando: una página en blanco también pasaría el contraste
const LISTA = "document.querySelector('#contenido')?.innerText.trim().length > 15 && !document.querySelector('.cargando')";

/** Cambia de pantalla sin recargar la app: es mucho más rápido que abrirla otra vez. */
const pasar = async (p, ruta) => {
  if (await p.evaluar('!document.querySelector("#root")?.children.length || !location.href.startsWith(' + JSON.stringify(base) + ')')) return p.ir(ruta);
  await p.evaluar(`history.pushState(null, '', ${JSON.stringify(ruta)}); dispatchEvent(new PopStateEvent('popstate')); 0`);
};

(async () => {
  const ids = await porTurno(preparar);
  const axe = fs.existsSync(AXE) ? fs.readFileSync(AXE, 'utf8') : null;
  if (!axe) console.log('Sin axe-core: no se mira el contraste (npm install en frontend)');
  const cierres = []; const problemas = []; let vistas = 0; const gasto = {}; const medir = async (n, f) => { const t = Date.now(); const r = await f(); gasto[n] = (gasto[n] || 0) + Date.now() - t; return r; };
  const recorrer = async (ancho, cuenta, lista) => {
    const elegidas = lista.filter(([n]) => !solo || solo.some((s) => n.startsWith(s)));
    if (!elegidas.length) return;
    const p = await medir('abrir', () => abrir({ base, ancho, alto: ancho < 700 ? 812 : 900, carpeta: carpeta && path.join(path.resolve(carpeta), String(ancho)) }));
    if (quieto) await p.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    try {
      if (cuenta !== 'nadie') {
        await medir('entrar', () => p.entrar(`${cuenta}@${dominio}`, clave));
        await p.evaluar("localStorage.setItem('welcome_coupon_seen_' + JSON.parse(localStorage.user).id, '1')");
        if (elegidas.some(([n]) => n.startsWith('pagar'))) await antes.carrito(p, ids);
      }
      for (const [nombre, ruta, accion] of elegidas) {
        p.errores.length = 0;
        try {
          await medir('pasar', () => pasar(p, ruta)); await pausa(600);
          for (let k = 0; !await p.evaluar(LISTA); k++) { if (k === 60) throw new Error('la página se quedó vacía o cargando'); await pausa(150); }
          if (accion) { await antes[accion](p, ids); await pausa(500); }
          if (axe) {
            await p.evaluar('window.axe ? 0 : (() => { ' + axe + '; return 0; })()');
            const malas = await medir('axe', () => p.evaluar(`axe.run(document, { runOnly: { type: 'rule', values: ${JSON.stringify(REGLAS)} } }).then((r) => r.violations.flatMap((v) => v.nodes.map((n) => v.id + '  ' + n.target.join(' ') + '  ' + (n.any[0]?.data?.contrastRatio ? n.any[0].data.contrastRatio + ' ' + n.any[0].data.fgColor + '/' + n.any[0].data.bgColor : ''))))`));
            for (const m of malas) problemas.push(`${ancho} ${nombre}  ${m}`);
          }
          if (carpeta) await medir('captura', () => p.captura(nombre, 100));
          else if (await p.evaluar(`document.documentElement.scrollWidth - Math.min(${ancho}, document.documentElement.clientWidth) > 1`)) problemas.push(`${ancho} ${nombre}  se sale a lo ancho`);
        } catch (error) { problemas.push(`${ancho} ${nombre}  ${error.message.slice(0, 300)}`); }
        vistas++;
        problemas.push(...p.errores.filter((e) => !e.includes('Request aborted')).map((e) => `${ancho} ${nombre}  consola: ${e.slice(0, 250)}`));
      }
    } finally { cierres.push(p.cerrar()); }
  };
  // Grupos de ocho pantallas como mucho, y ocho navegadores a la vez: así tarda menos de un minuto sin ahogar la computadora
  const cola = anchos.flatMap((ancho) => Object.entries(pantallas(ids)).flatMap(([cuenta, lista]) => {
    const partes = Math.ceil(lista.length / 8); const n = Math.ceil(lista.length / partes);
    return Array.from({ length: partes }, (_, k) => [ancho, cuenta, lista.slice(k * n, (k + 1) * n)]);
  })).sort((a, b) => b[2].length - a[2].length);
  await Promise.all(Array.from({ length: 8 }, async () => { while (cola.length) await recorrer(...cola.shift()); }));
  await Promise.all(cierres);
  console.log(problemas.sort().join('\n'));
  console.log(`\n${vistas} pantallas, ${problemas.length ? `${problemas.length} PROBLEMA(S)` : 'TODO BIEN'}`);
  if (process.env.MEDIR) console.log(gasto);
  process.exit(problemas.length ? 1 : 0);
})().catch((error) => { console.error('Error:', error.message); process.exit(1); });
