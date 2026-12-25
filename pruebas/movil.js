// Hace de la otra parte mientras se prueba una app de movil/: el cliente y el restaurante, o el repartidor.
// Uso:  node pruebas/navegador.js                      -> en otra terminal: la app de pruebas
//       node pruebas/movil.js listo [opciones]         -> un pedido pagado y listo; escribe su número y su PIN
//       node pruebas/movil.js pin <id>                 -> el PIN que ve el cliente
//       node pruebas/movil.js pin-nuevo <id>           -> el cliente genera otro PIN
//       node pruebas/movil.js tomar <id>               -> otro repartidor lo acepta antes
//       node pruebas/movil.js avanzar <id> <estado>    -> preparing | ready | delivering | delivered
//       node pruebas/movil.js propina <id> <monto>     -> el cliente da propina después de la entrega
//       node pruebas/movil.js ver <id>                 -> estado, repartidor y pago
//       node pruebas/movil.js entregas <repartidor>    -> lo que lleva una cuenta de repartidor
// Opciones de "listo": --pago=card|cash|transfer --entrega=hand|outside|door --propina=1.5 --instrucciones="..." --cuantos=2
//                      --calle="..." --referencia="..." --estado=preparing (para quedarse antes)
const api = `${process.env.API || 'http://127.0.0.1:5000'}/api`;
const dominio = process.env.DOMINIO || 'prueba.test';
const clave = process.env.CLAVE || 'Clave-De-Prueba-1';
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

const sesiones = {};
/** Una función para pedir como esa cuenta. Entra una sola vez por ejecución. */
const como = (cuenta) => async (metodo, ruta, cuerpo, archivo) => {
  sesiones[cuenta] ??= pedir(null, 'POST', '/auth/login', { email: `${cuenta}@${dominio}`, password: clave });
  return pedir((await sesiones[cuenta]).accessToken, metodo, ruta, cuerpo, archivo);
};
const cliente = como('cliente');
const local = como('la-esquina-naranja');

const verPedido = async (id) => (await cliente('GET', `/orders/${id}`)).order;

/** Los pasos que dan el restaurante y el repartidor, hasta llegar al estado pedido. */
async function avanzar(id, hasta, reparto = como('repartidor2')) {
  const pasos = [
    ['preparing', () => local('POST', `/restaurant/orders/${id}/accept`, { prep_minutes: 20 })],
    ['ready', () => local('POST', `/restaurant/orders/${id}/ready`)],
    ['delivering', async () => {
      if (!(await verPedido(id)).delivery_person_id) await reparto('POST', `/delivery/accept-order/${id}`).catch(() => {});
      await reparto('PATCH', `/delivery/mark-delivering/${id}`, {});
    }],
    ['delivered', async () => reparto('PATCH', `/delivery/confirm-delivery/${id}`, { pin: (await verPedido(id)).delivery_pin })],
  ];
  const orden = ['placed', ...pasos.map(([estado]) => estado)];
  if (!orden.includes(hasta)) throw new Error(`Estado desconocido: ${hasta}`);
  for (const [estado, hacer] of pasos) {
    const actual = orden.indexOf((await verPedido(id)).status);
    if (orden.indexOf(estado) <= actual) continue;
    if (orden.indexOf(estado) > orden.indexOf(hasta)) break;
    await hacer();
  }
}

async function crear(o = {}) {
  const { restaurants } = await pedir(null, 'GET', '/menu/restaurants');
  const naranja = restaurants.find((r) => r.name === 'La Esquina Naranja');
  const { categories } = await pedir(null, 'GET', `/menu/restaurants/${naranja.id}`);
  const productos = categories.flatMap((c) => c.products);
  const { order } = await cliente('POST', '/orders', {
    items: [{ product_id: productos[0].id, quantity: 2 }, { product_id: productos[5].id, quantity: 1 }],
    payment_method: o.pago || 'card', delivery_option: o.entrega || 'hand', tip: Number(o.propina ?? 1.5),
    delivery_instructions: o.instrucciones || undefined,
    delivery_address: { street: o.calle || 'Av. Inventada 742, edificio Los Ceibos, piso 3', city: 'Guayaquil', reference: o.referencia ?? 'Frente al parque' },
  });
  if (order.payment_method === 'card') await cliente('POST', '/payments', { order_id: order.id, payment_method: 'card', last_four: '4242' });
  if (order.payment_method === 'transfer') {
    await cliente('PUT', `/orders/${order.id}/receipt`, null, FOTO);
    await como('admin')('POST', `/admin/orders/${order.id}/confirm-payment`, { approved: true });
  }
  return order.id;
}

const resumen = (p) => ({ id: p.id, numero: `#${p.id.slice(0, 8).toUpperCase()}`, estado: p.status, pago: `${p.payment_method} ${p.payment_status}`, total: p.total, pin: p.delivery_pin, bloqueado: p.pin_blocked, repartidor: p.delivery_person_id });

const acciones = {
  listo: async (_, o) => {
    for (let i = 0; i < Number(o.cuantos || 1); i++) {
      const id = await crear(o);
      await avanzar(id, o.estado || 'ready');
      console.log(JSON.stringify(resumen(await verPedido(id))));
    }
  },
  pin: async ([id]) => console.log((await verPedido(id)).delivery_pin),
  'pin-nuevo': async ([id]) => console.log(JSON.stringify(await cliente('POST', `/orders/${id}/pin`))),
  tomar: async ([id]) => console.log(JSON.stringify(await como('repartidor2')('POST', `/delivery/accept-order/${id}`))),
  avanzar: async ([id, estado]) => { await avanzar(id, estado); console.log((await verPedido(id)).status); },
  propina: async ([id, monto]) => console.log(JSON.stringify(await cliente('POST', '/payments/tip', { order_id: id, amount: Number(monto), last_four: '4242' }))),
  ver: async ([id]) => console.log(JSON.stringify(resumen(await verPedido(id)))),
  entregas: async ([cuenta = 'repartidor']) => console.log((await como(cuenta)('GET', '/delivery/my-deliveries')).deliveries.map((d) => `${d.id} ${d.status} ${d.payment_method} ${d.delivery_option}`).join('\n')),
};

module.exports = { como, crear, avanzar, verPedido, pedir };
if (require.main === module) {
  const [accion, ...resto] = process.argv.slice(2);
  const o = Object.fromEntries(resto.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || 'si']; }));
  if (!acciones[accion]) { console.error(`Acciones: ${Object.keys(acciones).join(', ')}`); process.exit(1); }
  acciones[accion](resto.filter((a) => !a.startsWith('--')), o).catch((e) => { console.error(e.message); process.exit(1); });
}
