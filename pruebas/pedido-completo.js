// El pedido entre los cuatro roles: cobro, estados, cancelaciones, entrega con PIN y conexion en vivo.
// Cada prueba devuelve [funciona, detalle]. Ninguna depende de la hora en que corra.
const http = require('http');
const crypto = require('crypto');
const T = require('./entorno');
const { comprobar, ok, como } = require('./restaurantes');
const { pedir, crearUsuario, crearLocal, crearCupon, crearPedido, pedidoDe, ponerHorario, turnoRelativo, TODO_EL_DIA } = T;

const HORA = 60 * 60 * 1000;
const en = (horas) => new Date(Date.now() + horas * HORA).toISOString();
const fila = async (e, id) => (await e.pool.query('SELECT * FROM orders WHERE id=$1', [id])).rows[0];
const pagos = async (e, id) => (await e.pool.query('SELECT status, kind, amount FROM payments WHERE order_id=$1 ORDER BY created_at', [id])).rows;
const poner = (e, id, campos) => e.pool.query(`UPDATE orders SET ${Object.keys(campos).map((c, i) => `${c}=$${i + 2}`).join()} WHERE id=$1`, [id, ...Object.values(campos)]);
const pedirA = async (u, l, extra = {}) => ok(await como(u)('POST', '/api/orders', pedidoDe(l.producto, extra)), 201).order;
const pagar = (u, o) => como(u)('POST', '/api/payments', { order_id: o.id, payment_method: 'card', last_four: '4242' });
const equipo = async (e, campos) => {
  const l = await crearLocal(e, campos);
  const [u, a, d] = [await crearUsuario(e, { name: 'Carla Cliente Perez', phone: '0991112223' }), await crearUsuario(e, { role: 'admin' }), await crearUsuario(e, { role: 'delivery' })];
  return { l, u, a, d, local: como(l.cuenta), cliente: como(u), admin: como(a), reparto: como(d) };
};
/** Lleva un pedido a un estado por el camino normal. Con "soloPasos", solo da esos pasos. */
const llevarA = async (e, q, o, estado, soloPasos) => {
  const pasos = {
    preparing: () => q.local('POST', `/api/restaurant/orders/${o.id}/accept`, { prep_minutes: 20 }), ready: () => q.local('POST', `/api/restaurant/orders/${o.id}/ready`),
    delivering: async () => { ok(await q.reparto('POST', `/api/delivery/accept-order/${o.id}`)); return q.reparto('PATCH', `/api/delivery/mark-delivering/${o.id}`, {}); },
    delivered: async () => q.reparto('PATCH', `/api/delivery/confirm-delivery/${o.id}`, { pin: (await fila(e, o.id)).delivery_pin }),
  };
  for (const [paso, hacer] of Object.entries(pasos)) { if (soloPasos && !soloPasos.includes(paso)) continue; ok(await hacer()); if (paso === estado) break; }
};

const pedidos = [
  ['D1', 'Lo que paga el cliente y lo que recibe cada uno, con y sin cupon; el desglose es lo que se cobra', async (e) => {
    const { l, u, cliente } = await equipo(e); await e.pool.query('UPDATE products SET price=20 WHERE id=$1', [l.producto.id]);
    const deRestaurante = await crearCupon(e, { value: 20 }); await e.pool.query('UPDATE coupons SET restaurant_id=$2 WHERE id=$1', [deRestaurante.id, l.id]);
    const gratis = async (r) => { const c = await crearCupon(e, { type: 'free_shipping', value: 0 }); if (r) await e.pool.query('UPDATE coupons SET restaurant_id=$2 WHERE id=$1', [c.id, l.id]); return c.id; };
    // [caso, extra, descuento, IVA, envio, propina, total, restaurante, repartidor sin propina, plataforma]
    const casos = [
      ['sin cupon', { tip: 1.5 }, 0, 3, 2.5, 1.5, 27, 19, 2.5, 4],
      ['cupon de plataforma', { tip: 1.5, couponId: (await crearCupon(e, { value: 20 })).id }, 4, 2.4, 2.5, 1.5, 22.4, 18.4, 2.5, 0],
      ['cupon del restaurante', { tip: 1.5, couponId: deRestaurante.id }, 4, 2.4, 2.5, 1.5, 22.4, 15.2, 2.5, 3.2],
      ['retiro', { fulfillment: 'pickup' }, 0, 3, 0, 0, 23, 19, 0, 4],
      ['envio gratis de plataforma', { couponId: await gratis(false) }, 0, 3, 0, 0, 23, 19, 2.5, 1.5],
      ['envio gratis del restaurante', { couponId: await gratis(true) }, 0, 3, 0, 0, 23, 16.5, 2.5, 4],
    ];
    for (const [caso, extra, ...esperado] of casos) {
      const { quote: c } = ok(await cliente('POST', '/api/orders/quote', pedidoDe(l.producto, extra)));
      const o = await pedirA(u, l, { ...extra, expected_total: c.total }); const f = await fila(e, o.id);
      const real = [f.discount_amount, f.tax, f.delivery_fee, f.tip_amount, f.total, f.restaurant_payout, f.courier_fee, f.platform_net].map(Number);
      comprobar(real.join() === esperado.join(), `${caso}: ${real} y no ${esperado}`);
      comprobar([c.discount, c.tax, c.delivery_fee, c.tip, c.total].join() === esperado.slice(0, 5).join() && o.total === c.total, `${caso}: el desglose no es lo que se cobra`);
      comprobar(Math.round((esperado[5] + esperado[6] + esperado[3] + esperado[7]) * 100) === Math.round(esperado[4] * 100), `${caso}: no suma`);
    }
    // Con precios y tasas raros tambien cuadra al centavo: si no, la base no lo guarda
    await e.pool.query('UPDATE restaurants SET commission_rate=0.1735, tax_rate=0.12, delivery_fee=1.99 WHERE id=$1', [l.id]); await e.pool.query('UPDATE products SET price=7.33 WHERE id=$1', [l.producto.id]);
    for (const quantity of [1, 3, 7]) { const c = await crearCupon(e, { value: 33.3 }); await pedirA(u, l, { items: [{ product_id: l.producto.id, quantity }], couponId: c.id, tip: 0.33 }); }
    // Cambiar la comision o el precio no cambia los pedidos hechos
    const o = await pedirA(u, l); const antes = JSON.stringify(await fila(e, o.id)); await e.pool.query('UPDATE restaurants SET commission_rate=0.5 WHERE id=$1', [l.id]); comprobar(JSON.stringify(await fila(e, o.id)) === antes, 'el pedido hecho cambio');
    return [true, `${casos.length} casos con numeros exactos`];
  }],
  ['D2', 'Lo que no se puede pedir: cerrado, en pausa, suspendido, agotado, bajo el minimo, sin permiso o con datos inventados', async (e) => {
    const { l, u, cliente } = await equipo(e); const intento = (extra, quien = cliente) => quien('POST', '/api/orders', pedidoDe(l.producto, extra)); const rechaza = async (extra, texto, quien) => { const r = await intento(extra, quien); comprobar(r.estado === 400 && texto.test(r.datos.error), `${JSON.stringify(extra)}: ${r.estado} ${r.texto}`); };
    const r = (campos) => e.pool.query(`UPDATE restaurants SET ${campos} WHERE id=$1`, [l.id]);
    await ponerHorario(e, l.id, turnoRelativo(180, 120)); await rechaza({}, /cerrado/); const c = ok(await cliente('POST', '/api/orders/quote', pedidoDe(l.producto))).quote; comprobar(!c.can_order && /cerrado/.test(c.reason) && c.total === 14, 'la cotizacion no lo avisa'); await ponerHorario(e, l.id, TODO_EL_DIA);
    await r("paused_until=NOW()+INTERVAL '10 minutes', pause_reason='Sin gas'"); await rechaza({}, /Sin gas/); await r('paused_until=NULL');
    await r("status='suspended'"); await rechaza({}, /disponible/); await r("status='active'");
    await e.pool.query("UPDATE products SET sold_out_until=NOW()+INTERVAL '1 hour' WHERE id=$1", [l.producto.id]); const agotado = await intento({}); comprobar(agotado.estado === 400 && agotado.datos.unavailable[0] === l.producto.id, agotado.texto); await e.pool.query('UPDATE products SET sold_out_until=NULL WHERE id=$1', [l.producto.id]);
    await r('min_order=15'); await rechaza({}, /mínimo/); await r('min_order=0');
    for (const tip of [-1, 101, 0.001, '1', null, NaN]) comprobar((await intento({ tip })).estado === (tip === null || Number.isNaN(tip) ? 400 : 400), `propina ${tip}`);
    await rechaza({ fulfillment: 'pickup', tip: 1 }, /retiro/); await rechaza({ delivery_option: 'door' }, /puerta/); await rechaza({ delivery_option: 'ventana' }, /entrega/); await rechaza({ fulfillment: 'dron' }, /domicilio/);
    await rechaza({ delivery_address: undefined }, /dirección/); ok(await intento({ delivery_address: undefined, fulfillment: 'pickup' }), 201);
    for (const quien of [como(l.cuenta), como(await crearUsuario(e, { role: 'delivery' }))]) for (const ruta of ['/api/orders', '/api/orders/quote']) ok(await quien('POST', ruta, pedidoDe(l.producto)), 403);
    // Lo inventado se ignora
    const o = ok(await intento({ total: 1, subtotal: 1, commission_rate: 0, commission_amount: 0, tax_rate: 0, delivery_fee: 0, price: 1, status: 'delivered', payment_status: 'completed', restaurant_payout: 99, delivery_pin: '0000', user_id: crypto.randomUUID(), restaurant_id: e.restaurante }), 201).order; const f = await fila(e, o.id);
    comprobar(o.total === 14 && f.status === 'placed' && f.payment_status === 'pending' && Number(f.commission_amount) === 2 && f.user_id === u.id && f.restaurant_id === l.id, JSON.stringify(f));
    // El precio cambio mientras pagaba
    await e.pool.query('UPDATE products SET price=12 WHERE id=$1', [l.producto.id]); const antes = (await e.pool.query('SELECT count(*) FROM orders WHERE user_id=$1', [u.id])).rows[0].count; const x = await intento({ expected_total: 14 });
    comprobar(x.estado === 409 && x.datos.quote.total === 16.3 && (await e.pool.query('SELECT count(*) FROM orders WHERE user_id=$1', [u.id])).rows[0].count === antes, x.texto); ok(await intento({ expected_total: 16.3 }), 201);
    return [true, 'ok'];
  }],
  ['D3', 'Programar: hora valida, pago aprobado, llegada una hora antes y cancelacion si algo se pasa', async (e) => {
    const { l, u, a, cliente, local, admin } = await equipo(e); const q = { u, l };
    for (const [cuando, texto] of [[en(0.5), /una hora/], [en(7 * 24 + 1), /7 días/], [en(-5), /antelación/], ['2030-01-01', /válida/], ['mañana', /válida/], [12345, /válida/], [en(3).replace('Z', ''), /válida/]]) { const r = await cliente('POST', '/api/orders', pedidoDe(l.producto, { scheduled_for: cuando })); comprobar(r.estado === 400 && texto.test(r.datos.error), `${cuando}: ${r.texto}`); }
    // Cerrado ahora: se puede programar para cuando abra, pagando con cualquier metodo
    await ponerHorario(e, l.id, turnoRelativo(120, 300)); const cuando = en(4); const nuevo = (m) => pedirA(q.u, q.l, { scheduled_for: cuando, payment_method: m });
    const r = await cliente('POST', '/api/orders', pedidoDe(l.producto, { scheduled_for: en(2.5) })); comprobar(r.estado === 400 && /hora después de abrir/.test(r.datos.error), r.texto);
    const [ef, ta, tr] = [await nuevo('cash'), await nuevo('card'), await nuevo('transfer')];
    comprobar(ef.status === 'scheduled' && ta.status === 'pending' && tr.status === 'pending', 'estado al crear'); ok(await pagar(u, ta), 201); ok(await T.subirComprobante(tr, u), 201);
    comprobar(ok(await admin('GET', `/api/orders/${tr.id}`)).order.approval_warning === null, 'avisa de una cancelacion que no pasara'); ok(await admin('POST', `/api/admin/orders/${tr.id}/confirm-payment`));
    for (const o of [ef, ta, tr]) comprobar((await fila(e, o.id)).status === 'scheduled', 'no quedo programado');
    await T.ejecutarTareas(e); comprobar((await fila(e, ef.id)).status === 'scheduled', 'llego antes de tiempo'); ok(await local('POST', `/api/restaurant/orders/${ef.id}/accept`, { prep_minutes: 20 }), 400);
    // Falta menos de una hora: llega. Si para entonces estara cerrado, se cancela y se devuelve
    await ponerHorario(e, l.id, TODO_EL_DIA); await poner(e, ef.id, { scheduled_for: en(0.9) }); await T.ejecutarTareas(e); comprobar((await fila(e, ef.id)).status === 'placed', 'no llego una hora antes');
    ok(await local('POST', `/api/restaurant/orders/${ef.id}/accept`, { prep_minutes: 5 })); const f = await fila(e, ef.id); comprobar(Math.abs(new Date(f.estimated_delivery) - new Date(f.scheduled_for)) < 2000, `llegaria antes de la hora elegida: ${f.estimated_delivery}`);
    await ponerHorario(e, l.id, turnoRelativo(-300, 120)); await poner(e, ta.id, { scheduled_for: en(0.8) }); await T.ejecutarTareas(e); const c = await fila(e, ta.id); for (let i = 0; i < 40 && (await pagos(e, ta.id))[0].status !== 'refunded'; i++) await T.pausa(200);
    comprobar(c.status === 'cancelled' && c.cancelled_by === 'system' && /horario/.test(c.cancel_reason) && c.payment_status === 'refunded' && (await pagos(e, ta.id))[0].status === 'refunded', `horario cambiado: ${c.status} ${c.cancel_reason}`); await ponerHorario(e, l.id, TODO_EL_DIA);
    // Llega la hora sin pago aprobado, con y sin comprobante
    const [sinPagar, conComprobante, tarjeta] = [await nuevo('transfer'), await nuevo('transfer'), await nuevo('card')]; ok(await T.subirComprobante(conComprobante, u), 201);
    for (const o of [sinPagar, conComprobante, tarjeta]) await poner(e, o.id, { scheduled_for: en(-0.01) }); const tarde = await pagar(u, tarjeta); comprobar(tarde.estado === 400 && (await pagos(e, tarjeta.id)).length === 0, 'cobro despues de la hora');
    await T.ejecutarTareas(e); const estados = []; for (const o of [sinPagar, conComprobante, tarjeta]) { const x = await fila(e, o.id); estados.push(`${x.status}/${x.payment_status}`); } comprobar(estados.join() === 'cancelled/pending,cancelled/refund_review,cancelled/pending', estados.join());
    ok(await admin('POST', `/api/admin/orders/${conComprobante.id}/confirm-payment`), 400); ok(await pagar(u, tarjeta), 400);
    comprobar(ok(await admin('GET', '/api/admin/orders?refunds=true')).orders.some((o) => o.id === conComprobante.id), 'el administrador no lo ve por revisar');
    // Pago aprobado con menos de una hora: pasa directo. Durante una pausa, tambien llega
    const justo = await nuevo('card'); await poner(e, justo.id, { scheduled_for: en(0.5) }); await e.pool.query("UPDATE restaurants SET paused_until=NOW()+INTERVAL '2 hours', pause_reason='x' WHERE id=$1", [l.id]); ok(await pagar(u, justo), 201); comprobar((await fila(e, justo.id)).status === 'placed', 'no paso directo');
    comprobar(a.role === 'admin', ''); return [true, 'ok'];
  }],
  ['D4', 'Pago aprobado con el local cerrado, en pausa o suspendido: con tarjeta no se cobra, con transferencia se cancela y se devuelve', async (e) => {
    const { l, u, cliente, admin } = await equipo(e); const r = (campos) => e.pool.query(`UPDATE restaurants SET ${campos} WHERE id=$1`, [l.id]); const cupon = await crearCupon(e, { max_uses_per_user: 9 }); const usos = async () => (await e.pool.query('SELECT current_uses FROM coupons WHERE id=$1', [cupon.id])).rows[0].current_uses;
    const casos = [['cerrado', () => ponerHorario(e, l.id, turnoRelativo(180, 60)), () => ponerHorario(e, l.id, TODO_EL_DIA)], ['pausó', () => r("paused_until=NOW()+INTERVAL '1 hour', pause_reason='x'"), () => r('paused_until=NULL')], ['disponible', () => r("status='suspended'"), () => r("status='active'")]];
    for (const [texto, cerrar, abrir] of casos) {
      const t = await pedirA(u, l, { payment_method: 'transfer', couponId: cupon.id }); const c = await pedirA(u, l, { payment_method: 'card' }); ok(await T.subirComprobante(t, u), 201); await cerrar();
      const x = await pagar(u, c); comprobar(x.estado === 400 && /No se cobró/.test(x.datos.error) && (await pagos(e, c.id)).length === 0 && (await fila(e, c.id)).status === 'pending', `tarjeta ${texto}: ${x.texto}`);
      comprobar(/se cancelará/.test(ok(await admin('GET', `/api/orders/${t.id}`)).order.approval_warning), `el administrador no recibe el aviso (${texto})`);
      comprobar(await usos() === 1, 'cupon sin usar'); ok(await admin('POST', `/api/admin/orders/${t.id}/confirm-payment`)); const f = await fila(e, t.id);
      comprobar(f.status === 'cancelled' && f.payment_status === 'refund_pending' && f.cancel_reason.includes(texto) && await usos() === 0, `transferencia ${texto}: ${f.status} ${f.payment_status} ${f.cancel_reason}`);
      comprobar((await pagos(e, t.id)).map((p) => p.status).join() === 'refund_pending', 'pagos no lo sabe'); comprobar(ok(await cliente('GET', `/api/orders/${t.id}`)).order.cancel_reason.includes(texto), 'el cliente no lee el motivo');
      ok(await admin('POST', `/api/admin/orders/${t.id}/refund`, { result: 'not_received' }), 400); ok(await admin('POST', `/api/admin/orders/${t.id}/refund`, { result: 'returned' })); ok(await admin('POST', `/api/admin/orders/${t.id}/refund`, { result: 'returned' }), 400);
      comprobar((await pagos(e, t.id)).map((p) => p.status).join() === 'refunded' && (await fila(e, t.id)).payment_status === 'refunded', 'no queda devuelta'); await abrir(); ok(await pagar(u, c), 201);
    }
    // Cierra justo durante el cobro: ms4 ya cobro y avisa. Se cancela y se devuelve, una sola vez
    const o = await pedirA(u, l, { payment_method: 'card' }); const pago = await T.crearPago(e, await fila(e, o.id)); await e.bases.pagos.query("INSERT INTO pending_events (order_id,type,payload) VALUES ($1,'cobro_aprobado',$2)", [o.id, { payment_id: pago.id }]); await casos[1][1]();
    for (let i = 0; i < 60 && (await pagos(e, o.id))[0].status !== 'refunded'; i++) await T.pausa(200); const f = await fila(e, o.id); comprobar(f.status === 'cancelled' && f.payment_status === 'refunded' && (await pagos(e, o.id)).map((p) => p.status).join() === 'refunded', `durante el cobro: ${f.status}/${f.payment_status} ${JSON.stringify(await pagos(e, o.id))}`);
    return [true, 'ok'];
  }],
  ['D5', 'El restaurante acepta con minutos, rechaza con motivo y tiene 10 minutos; nada avanza solo', async (e) => {
    const { l, u, local, cliente } = await equipo(e); const acepta = (o, prep_minutes = 25) => local('POST', `/api/restaurant/orders/${o.id}/accept`, { prep_minutes }); const activos = async () => ok(await local('GET', '/api/restaurant/orders')).orders;
    const tarjeta = await pedirA(u, l, { payment_method: 'card' }); comprobar((await activos()).length === 0, 've un pedido sin pagar'); ok(await acepta(tarjeta), 404); ok(await local('GET', `/api/restaurant/orders/${tarjeta.id}`), 404); ok(await pagar(u, tarjeta), 201);
    const o = await pedirA(u, l, { special_instructions: 'Sin cebolla' }); const lista = await activos(); comprobar(lista.length === 2 && lista[1].special_instructions === 'Sin cebolla' && lista[1].items[0].quantity === 1, 'no aparecen');
    for (const mal of [0, 181, 2.5, '20', undefined]) ok(await acepta(o, mal === undefined ? null : mal), 400);
    ok(await local('POST', '/api/menu/mine/busy', { extra_minutes: 15, minutes: 60 })); ok(await acepta(o)); const f = await fila(e, o.id); comprobar(f.prep_minutes === 40 && Math.abs(new Date(f.estimated_ready_at) - Date.now() - 40 * 60000) < 5000, `minutos ${f.prep_minutes}`);
    comprobar(ok(await cliente('GET', `/api/orders/${o.id}`)).order.estimated_delivery, 'el cliente no ve la hora'); ok(await acepta(o), 400);
    // El tiempo de preparacion no lo marca listo
    await poner(e, o.id, { preparing_at: en(-5), estimated_ready_at: en(-4) }); await T.ejecutarTareas(e); comprobar((await fila(e, o.id)).status === 'preparing', 'avanzo solo'); ok(await local('POST', `/api/restaurant/orders/${o.id}/ready`));
    // Rechazar
    const c = await crearCupon(e); const r = await pedirA(u, l, { payment_method: 'card', couponId: c.id }); ok(await pagar(u, r), 201); for (const reason of ['', '   ', 'x'.repeat(201), null]) ok(await local('POST', `/api/restaurant/orders/${r.id}/reject`, { reason }), 400);
    ok(await local('POST', `/api/restaurant/orders/${r.id}/reject`, { reason: 'Se acabó el arroz' })); const v = ok(await cliente('GET', `/api/orders/${r.id}`)).order; comprobar(v.status === 'cancelled' && v.cancel_reason === 'Se acabó el arroz' && v.cancelled_by === 'restaurant' && v.payment_status === 'refunded', JSON.stringify(v));
    comprobar((await pagos(e, r.id))[0].status === 'refunded' && (await e.pool.query('SELECT current_uses FROM coupons WHERE id=$1', [c.id])).rows[0].current_uses === 0, 'sin devolver'); comprobar(ok(await cliente('GET', '/api/notifications')).notifications.some((n) => n.message.includes('Se acabó el arroz')), 'el aviso no dice el motivo'); ok(await local('POST', `/api/restaurant/orders/${r.id}/reject`, { reason: 'x' }), 400);
    // A los 10 minutos ya no se puede aceptar, aunque la tarea no haya pasado todavia; luego se cancela, y repetir no cambia nada
    await poner(e, tarjeta.id, { placed_at: en(-9.9 / 60) }); await T.ejecutarTareas(e); comprobar((await fila(e, tarjeta.id)).status === 'placed', 'se cancelo antes de los 10 minutos'); await poner(e, tarjeta.id, { placed_at: en(-10.1 / 60) }); const x = await acepta(tarjeta); comprobar(x.estado === 400 && /10 minutos/.test(x.datos.error), x.texto);
    await T.ejecutarTareas(e); await T.ejecutarTareas(e); const t = await fila(e, tarjeta.id); comprobar(t.status === 'cancelled' && t.cancelled_by === 'system' && t.payment_status === 'refunded' && /10 minutos/.test(t.cancel_reason), `${t.status} ${t.cancel_reason}`);
    comprobar(Number((await e.pool.query("SELECT count(*) FROM order_status_history WHERE order_id=$1 AND status='cancelled'", [t.id])).rows[0].count) === 1 && (await pagos(e, t.id)).length === 1 && ok(await cliente('GET', '/api/notifications?limit=50')).notifications.filter((n) => n.related_order_id === t.id && n.title === '❌ Pedido cancelado').length === 1, 'se cancelo mas de una vez');
    return [true, 'ok'];
  }],
  ['D6', 'Suspender un restaurante cancela lo que no acepto y deja terminar lo aceptado, tambien si pedidos estaba apagado', async (e) => {
    const q = await equipo(e); const { l, u, admin } = q; const cupon = await crearCupon(e, { max_uses_per_user: 9 });
    const preparar = async () => {
      const m = { pending: await pedirA(u, l, { payment_method: 'transfer', couponId: cupon.id }), scheduled: await pedirA(u, l, { scheduled_for: en(5), payment_method: 'card' }), placed: await pedirA(u, l, { payment_method: 'card' }) };
      ok(await T.subirComprobante(m.pending, u), 201); ok(await pagar(u, m.scheduled), 201); ok(await pagar(u, m.placed), 201);
      for (const s of ['preparing', 'ready', 'delivering']) { m[s] = await pedirA(u, l); await llevarA(e, q, m[s], s); } return m;
    };
    const estado = async (m) => { const s = {}; for (const [k, o] of Object.entries(m)) { const f = await fila(e, o.id); s[k] = `${f.status}/${f.payment_status}`; } return JSON.stringify(s); };
    const ESPERADO = JSON.stringify({ pending: 'cancelled/refund_review', scheduled: 'cancelled/refunded', placed: 'cancelled/refunded', preparing: 'preparing/pending', ready: 'ready/pending', delivering: 'delivering/pending' });
    const suspender = (status) => admin('PATCH', `/api/menu/admin/restaurants/${l.id}/status`, { status });
    const uno = await preparar(); ok(await suspender('suspended')); comprobar(await estado(uno) === ESPERADO, `al suspender: ${await estado(uno)}`); comprobar((await e.pool.query('SELECT current_uses FROM coupons WHERE id=$1', [cupon.id])).rows[0].current_uses === 0, 'cupon'); ok(await admin('POST', `/api/admin/orders/${uno.pending.id}/confirm-payment`), 400);
    // Los aceptados se terminan con el restaurante suspendido
    ok(await q.local('POST', `/api/restaurant/orders/${uno.preparing.id}/ready`)); const repartir = ['delivering', 'delivered'];
    for (const s of ['preparing', 'ready', 'delivering']) await llevarA(e, q, uno[s], 'delivered', s === 'delivering' ? repartir.slice(1) : repartir);
    comprobar(['preparing', 'ready', 'delivering'].length === 3 && /delivered\/completed.*delivered\/completed.*delivered\/completed/.test(await estado(uno)), `no se terminaron: ${await estado(uno)}`); ok(await suspender('active'));
    // El dinero de la transferencia sin aprobar: el administrador dice si llego
    ok(await admin('POST', `/api/admin/orders/${uno.pending.id}/refund`, { result: 'x' }), 400); ok(await admin('POST', `/api/admin/orders/${uno.pending.id}/refund`, { result: 'returned' })); comprobar((await pagos(e, uno.pending.id)).map((p) => p.status).join() === 'refunded', 'no consta la devolucion');
    // Con pedidos apagado: se suspende, y al encender se cumple. Tambien lo que vencio mientras tanto
    const dos = await preparar(); const l2 = await crearLocal(e); const vencidos = { sinRespuesta: await pedirA(u, l2, { payment_method: 'card' }), horaPasada: await pedirA(u, l2, { scheduled_for: en(3) }), aTiempo: await pedirA(u, l2, { scheduled_for: en(3) }) }; ok(await pagar(u, vencidos.sinRespuesta), 201);
    comprobar(await e.apagar('ms3-pedidos'), 'no se apago'); try { ok(await suspender('suspended')); await poner(e, vencidos.sinRespuesta.id, { placed_at: en(-1) }); await poner(e, vencidos.horaPasada.id, { scheduled_for: en(-1) }); await poner(e, vencidos.aTiempo.id, { scheduled_for: en(0.7) }); } finally { comprobar(await e.encender('ms3-pedidos'), 'no volvio'); }
    for (let i = 0; i < 40 && (await estado(dos) !== ESPERADO || (await fila(e, vencidos.aTiempo.id)).status !== 'placed'); i++) await T.pausa(200); comprobar(await estado(dos) === ESPERADO, `al encender: ${await estado(dos)}`);
    comprobar(await estado(vencidos) === JSON.stringify({ sinRespuesta: 'cancelled/refunded', horaPasada: 'cancelled/pending', aTiempo: 'placed/pending' }), `vencidos: ${await estado(vencidos)}`); comprobar((await fila(e, vencidos.horaPasada.id)).placed_at === null, 'le llego al restaurante');
    return [true, 'ok'];
  }],
  ['D7', 'Quien puede hacer cada cambio: todos los roles, desde todos los estados, hacia todos los estados', async (e) => {
    const q = await equipo(e); const { l, u, a, d } = q; const ESTADOS = ['pending', 'scheduled', 'placed', 'preparing', 'ready', 'delivering', 'delivered', 'cancelled'];
    const E = require('path').join(T.RAIZ, 'backend/ms3-pedidos/src'); const permitidos = {
      cliente: { cancelled: ['pending', 'scheduled', 'placed'] }, restaurante: { preparing: ['placed'], cancelled: ['placed'], ready: ['preparing'] },
      repartidor: { delivering: ['ready'], delivered: ['delivering'] }, administrador: { preparing: ['placed'], ready: ['preparing'], cancelled: ['pending', 'scheduled', 'placed', 'preparing', 'ready', 'delivering'] },
    };
    const acciones = (o) => ({
      cliente: [[u, 'cancelled', 'PATCH', `/api/orders/${o}/cancel`, {}], [u, 'delivered', 'PATCH', `/api/orders/${o}/confirm-delivery`, {}]],
      restaurante: [[l.cuenta, 'preparing', 'POST', `/api/restaurant/orders/${o}/accept`, { prep_minutes: 10 }], [l.cuenta, 'cancelled', 'POST', `/api/restaurant/orders/${o}/reject`, { reason: 'x' }], [l.cuenta, 'ready', 'POST', `/api/restaurant/orders/${o}/ready`, {}], [l.cuenta, 'delivered', 'POST', `/api/restaurant/orders/${o}/deliver`, { pin: '1234' }]],
      repartidor: [[d, 'delivering', 'PATCH', `/api/delivery/mark-delivering/${o}`, {}], [d, 'delivered', 'PATCH', `/api/delivery/confirm-delivery/${o}`, { pin: '1234' }], ...ESTADOS.map((s) => [d, s, 'PATCH', `/api/orders/${o}/status`, { status: s, pin: '1234' }])],
      administrador: ['confirmed', ...ESTADOS].flatMap((s) => [[a, s, 'PATCH', `/api/admin/orders/${o}/status`, { status: s }], [a, s, 'PATCH', `/api/orders/${o}/status`, { status: s }]]),
    });
    const base = await pedirA(u, l); const mal = []; let n = 0;
    for (const desde of ESTADOS) for (const [rol, lista] of Object.entries(acciones(base.id))) for (const [quien, hacia, metodo, ruta, cuerpo] of lista) {
      await e.pool.query("UPDATE orders SET status=$2, placed_at=NOW(), delivery_person_id=$3, delivery_pin='1234', pin_attempts=0, scheduled_for=NOW()+INTERVAL '3 hours' WHERE id=$1", [base.id, desde, ['ready', 'delivering', 'delivered'].includes(desde) ? d.id : null]);
      const r = await como(quien)(metodo, ruta, cuerpo); const queda = (await fila(e, base.id)).status; const puede = permitidos[rol][hacia]?.includes(desde) ?? false; n++;
      if (puede ? (r.estado !== 200 || queda !== hacia) : (r.estado < 400 || queda !== desde)) mal.push(`${rol} ${desde}->${hacia}: ${r.estado}, queda ${queda}`);
    }
    // El retiro lo entrega el restaurante, y ningun repartidor
    const retiro = await pedirA(u, l, { fulfillment: 'pickup' }); await llevarA(e, q, retiro, 'ready'); for (const r of [await q.reparto('POST', `/api/delivery/accept-order/${retiro.id}`), await q.reparto('PATCH', `/api/delivery/mark-delivering/${retiro.id}`, {})]) if (r.estado < 400) mal.push('un repartidor toma un retiro');
    // Los pedidos anteriores a la sesion 5
    const viejo = await crearPedido(e, u, { status: 'delivering' }); if ((await q.cliente('PATCH', `/api/orders/${viejo.id}/confirm-delivery`, {})).estado !== 200) mal.push('el cliente no puede confirmar un pedido antiguo');
    comprobar(E, ''); return [mal.length === 0, mal.length ? mal.slice(0, 8).join('; ') : `${n} combinaciones`];
  }],
  ['D8', 'Un restaurante no ve ni toca nada de otro, y del cliente ve lo justo', async (e) => {
    const q = await equipo(e, { name: 'Local Ajeno Uno' }); const intruso = await crearLocal(e); const x = como(intruso.cuenta); const { l, u, local } = q; const o = await pedirA(u, l, { delivery_instructions: 'Clave del porton 4455', special_instructions: 'Sin sal' }); const mal = [];
    const foto = async () => JSON.stringify([await fila(e, o.id), (await e.pool.query('SELECT * FROM products WHERE restaurant_id=$1 ORDER BY id', [l.id])).rows, (await e.pool.query('SELECT * FROM restaurants WHERE id=$1', [l.id])).rows]); const antes = await foto();
    for (const [m, r, c] of [['GET', ''], ['POST', '/accept', { prep_minutes: 10 }], ['POST', '/reject', { reason: 'x' }], ['POST', '/ready', {}], ['POST', '/deliver', { pin: '1234' }]]) { const y = await x(m, `/api/restaurant/orders/${o.id}${r}`, c); if (y.estado !== 404) mal.push(`${m} ${r}: ${y.estado}`); }
    for (const r of ['/api/restaurant/orders', '/api/restaurant/orders?group=history', `/api/restaurant/orders?restaurant_id=${l.id}`, `/api/orders/${o.id}`, `/api/orders?restaurant_id=${l.id}`, `/api/payments/order/${o.id}`, `/api/orders/${o.id}/receipt`]) { const y = await x('GET', r); if (y.texto.includes(o.id) || y.texto.includes('Sin sal')) mal.push(`ve ${r}`); }
    for (const [m, r, c] of [['PATCH', `/api/orders/${o.id}/status`, { status: 'preparing' }], ['PATCH', `/api/orders/${o.id}/cancel`, {}], ['POST', `/api/orders/${o.id}/pin`, {}], ['PATCH', `/api/admin/orders/${o.id}/status`, { status: 'preparing' }]]) if ((await x(m, r, c)).estado < 400) mal.push(`puede ${m} ${r}`);
    if (await foto() !== antes) mal.push('algo cambio');
    // Lo que ve el propio restaurante
    for (const r of ['/api/restaurant/orders', `/api/restaurant/orders/${o.id}`]) { const y = await local('GET', r); if (!y.texto.includes('Carla C.')) mal.push('no ve el nombre corto'); for (const [que, dato] of Object.entries({ apellido: 'Cliente Perez', correo: u.email, telefono: u.phone, direccion: 'Calle Falsa', porton: '4455', id: u.id, pin: '"delivery_pin"', plataforma: 'platform_net' })) if (y.texto.includes(dato)) mal.push(`ve ${que} en ${r}`); }
    return [mal.length === 0, mal.length ? mal.join('; ') : 'ok'];
  }],
  ['D9', 'Entrega: PIN con 5 intentos, en la puerta sin PIN, retiro en el local y datos del cliente solo al aceptar', async (e) => {
    const q = await equipo(e); const { l, u, d, local, reparto, cliente, admin } = q; const entrega = (o, pin) => reparto('PATCH', `/api/delivery/confirm-delivery/${o.id}`, { pin });
    const o = await pedirA(u, l, { delivery_instructions: 'Timbre dos veces', tip: 1 }); await llevarA(e, q, o, 'ready'); const pin = (await fila(e, o.id)).delivery_pin; const otro = pin === '0000' ? '1111' : '0000';
    const disponibles = await reparto('GET', '/api/delivery/available-orders'); const v = disponibles.datos.orders.find((x) => x.id === o.id); comprobar(v && v.earnings === '3.50' && v.collect_amount === '15.00' && v.restaurant_name && v.street, JSON.stringify(v));
    comprobar(!/Carla|0991112223|Timbre|@prueba/.test(disponibles.texto), 've datos del cliente antes de aceptar'); ok(await entrega(o, pin), 404); ok(await reparto('POST', `/api/delivery/accept-order/${o.id}`)); const mias = await reparto('GET', '/api/delivery/my-deliveries'); comprobar(/Carla/.test(mias.texto) && /0991112223/.test(mias.texto) && /Timbre/.test(mias.texto), 'no ve a quien entregar');
    ok(await entrega(o, pin), 404); ok(await reparto('PATCH', `/api/delivery/mark-delivering/${o.id}`, {})); for (const x of [undefined, '', '12', 1234, { length: 4 }]) ok(await entrega(o, x), 400); comprobar((await fila(e, o.id)).pin_attempts === 0, 'gasta intentos sin PIN');
    const otroRepartidor = await crearUsuario(e, { role: 'delivery' }); ok(await como(otroRepartidor)('PATCH', `/api/delivery/confirm-delivery/${o.id}`, { pin }), 404); comprobar((await fila(e, o.id)).pin_attempts === 0, 'otro gasta los intentos');
    const juntos = await Promise.all(Array.from({ length: 20 }, () => entrega(o, otro))); comprobar(juntos.filter((r) => r.estado === 400).length === 4 && juntos.filter((r) => r.estado === 423).length === 16 && (await fila(e, o.id)).pin_attempts === 5, `intentos: ${juntos.map((r) => r.estado)}`); ok(await entrega(o, pin), 423); comprobar((await fila(e, o.id)).status === 'delivering', 'entrego bloqueado');
    // Otro PIN: lo pide el cliente o el administrador, que no lo ve
    ok(await reparto('POST', `/api/orders/${o.id}/pin`, {}), 404); const r = await admin('POST', `/api/orders/${o.id}/pin`, {}); ok(r); const nuevo = (await fila(e, o.id)).delivery_pin; comprobar(!r.texto.includes(nuevo) && (await fila(e, o.id)).pin_attempts === 0, 'el administrador ve el PIN'); const suyo = ok(await cliente('POST', `/api/orders/${o.id}/pin`, {})).delivery_pin; comprobar(/^\d{4}$/.test(suyo), 'sin PIN nuevo');
    // El PIN no sale en ninguna respuesta que no sea del cliente
    for (const [quien, rutas] of [[reparto, ['/api/delivery/my-deliveries', '/api/delivery/available-orders', '/api/delivery/history']], [local, ['/api/restaurant/orders', `/api/restaurant/orders/${o.id}`]], [admin, [`/api/orders/${o.id}`, '/api/admin/orders']]]) for (const ruta of rutas) { const x = await quien('GET', ruta); comprobar(x.estado === 200 && !/"delivery_pin"/.test(x.texto), `PIN en ${ruta}`); }
    comprobar(ok(await cliente('GET', `/api/orders/${o.id}`)).order.delivery_pin === suyo, 'el cliente no lo ve'); const fin = await entrega(o, suyo); ok(fin); comprobar(!/delivery_pin/.test(fin.texto) && (await fila(e, o.id)).payment_status === 'completed', 'entrega'); comprobar(ok(await cliente('GET', `/api/orders/${o.id}`)).order.delivery_pin === null, 'sigue mostrando el PIN');
    // En la puerta: pagado y sin PIN. El cliente no confirma
    const p = await pedirA(u, l, { payment_method: 'card', delivery_option: 'door' }); ok(await pagar(u, p), 201); await llevarA(e, q, p, 'delivering'); ok(await cliente('PATCH', `/api/orders/${p.id}/confirm-delivery`, {}), 400); ok(await entrega(p));
    // Retiro: lo ve el restaurante, no los repartidores, y pide el PIN
    const t = await pedirA(u, l, { fulfillment: 'pickup' }); await llevarA(e, q, t, 'ready'); comprobar(!ok(await reparto('GET', '/api/delivery/available-orders')).orders.some((x) => x.id === t.id), 'el retiro sale a reparto'); const tp = (await fila(e, t.id)).delivery_pin;
    ok(await local('POST', `/api/restaurant/orders/${t.id}/deliver`, { pin: tp === '9999' ? '8888' : '9999' }), 400); ok(await local('POST', `/api/restaurant/orders/${t.id}/deliver`, { pin: tp })); comprobar((await fila(e, t.id)).status === 'delivered', 'retiro');
    // Nadie se lleva su propio pedido
    const propio = await pedirA(u, l); await llevarA(e, q, propio, 'ready'); await poner(e, propio.id, { user_id: d.id }); comprobar(!ok(await reparto('GET', '/api/delivery/available-orders')).orders.some((x) => x.id === propio.id), 've el suyo'); ok(await reparto('POST', `/api/delivery/accept-order/${propio.id}`), 400);
    comprobar(!e.registro.join('').includes(`"${suyo}"`), 'el PIN aparece en los registros'); return [true, 'ok'];
  }],
  ['D10', 'Propina despues de la entrega, ganancias y efectivo por entregar', async (e) => {
    const q = await equipo(e); const { l, u, d, reparto } = q; await e.pool.query('UPDATE products SET price=20 WHERE id=$1', [l.producto.id]); const propina = (o, amount, extra = {}, quien = u) => como(quien)('POST', '/api/payments/tip', { order_id: o.id, amount, last_four: '4242', ...extra }); const g = async () => ok(await reparto('GET', '/api/delivery/earnings'));
    const efectivo = await pedirA(u, l, { tip: 1.5 }); await llevarA(e, q, efectivo, 'delivered'); let x = await g(); comprobar(Number(x.earnings.total) === 4 && x.cash.owed === '23.00' && x.cash.orders.length === 1, `efectivo: ${JSON.stringify(x)}`);
    const tarjeta = await pedirA(u, l, { payment_method: 'card' }); ok(await propina(tarjeta, 2), 400); ok(await pagar(u, tarjeta), 201); await llevarA(e, q, tarjeta, 'delivered'); x = await g(); comprobar(Number(x.earnings.total) === 6.5 && x.cash.owed === '23.00', 'la tarjeta cambio la deuda');
    for (const mal of [0, -1, 101, 1.005, '2']) ok(await propina(tarjeta, mal), 400); ok(await propina(tarjeta, 2, {}, await crearUsuario(e)), 404); ok(await propina(tarjeta, 2, { last_four: '0002' }), 400); ok(await propina(efectivo, 1), 400);
    const varias = await Promise.all(Array.from({ length: 6 }, () => propina(tarjeta, 2))); comprobar(varias.filter((r) => r.estado === 201).length === 1, `propinas a la vez: ${varias.map((r) => r.estado)}`); for (let i = 0; i < 30 && Number((await fila(e, tarjeta.id)).tip_after_amount) !== 2; i++) await T.pausa(200);
    x = await g(); comprobar(Number(x.earnings.total) === 8.5 && x.cash.owed === '23.00' && Number((await fila(e, tarjeta.id)).total) === 25.5, `despues de la propina: ${JSON.stringify(x.earnings)}`); const cobros = await pagos(e, tarjeta.id); comprobar(cobros.filter((p) => p.status === 'completed').map((p) => p.kind).sort().join() === 'order,tip', JSON.stringify(cobros));
    ok(await propina(tarjeta, 1), 400); const vieja = await pedirA(u, l); await llevarA(e, q, vieja, 'delivered'); await poner(e, vieja.id, { delivered_at: en(-8 * 24) }); ok(await propina(vieja, 1), 400); const retiro = await pedirA(u, l, { fulfillment: 'pickup' }); await poner(e, retiro.id, { status: 'delivered', delivered_at: en(0) }); ok(await propina(retiro, 1), 400);
    // Un cupon grande deja lo cobrado por debajo de su ganancia: se le resta de lo que debe
    const c = await crearCupon(e, { value: 100 }); const barato = await pedirA(u, l, { couponId: c.id, tip: 1 }); comprobar(barato.total === 3.5, `con cupon total: ${barato.total}`); await llevarA(e, q, barato, 'delivered'); comprobar(ok(await reparto('GET', '/api/delivery/history')).history.length === 4, 'historial');
    ok(await reparto('PUT', '/api/delivery/location', { latitude: -0.18, longitude: -78.46 })); ok(await reparto('PUT', '/api/delivery/location', { latitude: -0.19, longitude: -78.46, accuracy_meters: 5 })); for (const mal of [{}, { latitude: 91, longitude: 0 }, { latitude: '1', longitude: 1 }]) ok(await reparto('PUT', '/api/delivery/location', mal), 400);
    comprobar(Number((await e.bases.pedidos.query('SELECT count(*) FROM courier_locations WHERE courier_id=$1', [d.id])).rows[0].count) === 1, 'ubicacion'); return [true, 'ok'];
  }],
  ['D11', 'Conexion en vivo: solo con token en la cabecera, cada uno recibe lo suyo y se cierra si la cuenta deja de valer', async (e) => {
    const q = await equipo(e); const { l, u, d, a } = q; const intruso = await crearLocal(e); const abiertas = [];
    const abrir = (cabeceras, ruta = '/api/live') => new Promise((listo, falla) => {
      const p = http.get(`${T.GW}${ruta}`, { headers: cabeceras }, (r) => { const c = { estado: r.statusCode, texto: '', cerrada: false, eventos: () => [...c.texto.matchAll(/data: (.*)/g)].map((m) => JSON.parse(m[1])), cerrar: () => p.destroy() }; abiertas.push(c); r.setEncoding('utf8'); r.on('data', (x) => { c.texto += x; }); r.on('close', () => { c.cerrada = true; }); listo(c); });
      p.on('error', falla);
    });
    const de = (token, extra) => abrir({ Authorization: `Bearer ${token}`, ...extra }); const hasta = async (f, texto) => { for (let i = 0; i < 40; i++) { if (f()) return; await T.pausa(100); } throw new Error(texto); };
    try {
      for (const [cab, ruta] of [[{}, undefined], [{ Authorization: 'Bearer x' }, undefined], [{}, `/api/live?token=${u.token}`], [{}, `/api/live?access_token=${u.token}`], [{ Authorization: `Bearer ${T.jwt.sign({ userId: u.id }, e.env.JWT_SECRET, { expiresIn: -5 })}` }, undefined]]) comprobar((await abrir(cab, ruta)).estado === 401, `entra sin token valido: ${ruta}`);
      const [cu, cl, cx, cd, ca, extrano] = [await de(u.token), await de(l.cuenta.token), await de(intruso.cuenta.token), await de(d.token), await de(a.token), await de((await crearUsuario(e)).token)]; comprobar([cu, cl, cx, cd, ca].every((c) => c.estado === 200), 'no conecta');
      const sinPagar = await pedirA(u, l, { payment_method: 'card' }); const inicio = Date.now(); const o = await pedirA(u, l); await hasta(() => cl.eventos().some((x) => x.order_id === o.id && x.type === 'placed'), 'el restaurante no se entera'); const ms = Date.now() - inicio;
      comprobar(!cl.eventos().some((x) => x.order_id === sinPagar.id), 'se entera de uno sin pagar'); ok(await pagar(u, sinPagar), 201); await hasta(() => cl.eventos().some((x) => x.order_id === sinPagar.id), 'no se entera al pagarse');
      await llevarA(e, q, o, 'ready'); await hasta(() => cd.eventos().some((x) => x.type === 'available') && cu.eventos().some((x) => x.type === 'ready'), 'repartidor o cliente sin aviso'); comprobar(!cd.eventos().some((x) => x.order_id), 'el repartidor recibe datos de un pedido que no es suyo');
      await T.pausa(300); comprobar(cx.eventos().length === 0 && extrano.eventos().length === 0 && ca.eventos().length > 3, 'le llega a quien no debe, o no al administrador'); comprobar(![cu, cl, cd, ca].some((c) => /delivery_pin|email|street|user_id/.test(c.texto)), 'lleva datos personales');
      // Una notificacion nueva le llega solo a su dueno, y cuando llega ya se puede leer
      const avisos = (c) => c.eventos().filter((x) => x.type === 'notice'); await hasta(() => avisos(cu).length >= 2 && avisos(cl).length >= 1, 'las notificaciones no llegan en vivo');
      const suyas = async (persona) => Number((await e.pool.query('SELECT count(*) FROM notifications WHERE user_id=$1', [persona.id])).rows[0].count); await T.pausa(200);
      comprobar(avisos(cu).length === await suyas(u) && avisos(cl).length === await suyas(l.cuenta), 'avisos y notificaciones no coinciden'); comprobar(avisos(ca).length === await suyas(a) && !avisos(cd).length, 'el administrador o el repartidor reciben notificaciones ajenas');
      // Se pone al dia con el ultimo evento que vio
      const id = Number(cu.texto.match(/id: (\d+)/)[1]); const vuelve = await de(u.token, { 'Last-Event-ID': String(id) }); await hasta(() => vuelve.eventos().length === cu.eventos().length - 1, `no recupera: ${vuelve.eventos().length} de ${cu.eventos().length - 1}`);
      // Token que vence y cuenta desactivada
      const corto = await de(T.jwt.sign({ userId: u.id, role: 'customer' }, e.env.JWT_SECRET, { expiresIn: 1 })); await hasta(() => corto.cerrada, 'sigue abierta con el token vencido'); comprobar(!cu.cerrada, 'cerro la que vale');
      ok(await q.admin('PATCH', `/api/users/${d.id}/status`, { is_active: false })); ok(await q.reparto('GET', '/api/delivery/my-deliveries'), 401); await hasta(() => cd.cerrada && !cu.cerrada, `cuenta desactivada: cerrada ${cd.cerrada}; la activa: ${cu.cerrada}`);
      comprobar(!e.registro.join('').includes(u.token.split('.')[2]), 'el token esta en los registros');
      return [true, `el restaurante se entera en ${ms} ms`];
    } finally { abiertas.forEach((c) => c.cerrar()); }
  }],
  ['D12', 'Si el menu o los pagos se caen, no queda nada a medias', async (e) => {
    const { l, u, a, admin } = await equipo(e); const t = await pedirA(u, l, { payment_method: 'transfer' }); ok(await T.subirComprobante(t, u), 201); const c = await pedirA(u, l, { payment_method: 'card' }); const p = await pedirA(u, l, { scheduled_for: en(2) }); await poner(e, p.id, { scheduled_for: en(0.5) });
    comprobar(await e.apagar('ms2-menu'), 'no se apago'); try {
      ok(await admin('POST', `/api/admin/orders/${t.id}/confirm-payment`), 503); ok(await pagar(u, c), 503); await T.ejecutarTareas(e); for (const [o, s] of [[t, 'pending'], [c, 'pending'], [p, 'scheduled']]) comprobar((await fila(e, o.id)).status === s && (await pagos(e, o.id)).length === 0, 'cambio algo sin poder comprobar el horario');
      ok(await como(a)('GET', `/api/orders/${t.id}`)); ok(await como(l.cuenta)('GET', '/api/restaurant/orders'));
    } finally { comprobar(await e.encender('ms2-menu'), 'no volvio'); }
    await T.ejecutarTareas(e); comprobar((await fila(e, p.id)).status === 'placed', 'no se puso al dia'); ok(await admin('POST', `/api/admin/orders/${t.id}/confirm-payment`)); ok(await pagar(u, c), 201); for (const o of [t, c]) comprobar((await fila(e, o.id)).status === 'placed', 'no llego');
    return [true, 'ok'];
  }],
  ['D13', 'No se desactiva ni se cambia de rol a un repartidor con una entrega en curso', async (e) => {
    const q = await equipo(e); const { l, u, d, admin } = q; const o = await pedirA(u, l); await llevarA(e, q, o, 'ready'); ok(await q.reparto('POST', `/api/delivery/accept-order/${o.id}`));
    const rol = (role) => admin('PATCH', `/api/users/${d.id}/role`, { role }); const activo = (is_active) => admin('PATCH', `/api/users/${d.id}/status`, { is_active });
    const rechazan = async (cuando) => {
      for (const r of [await rol('customer'), await activo(false)]) comprobar(r.estado === 409 && /entrega/.test(r.datos.error), `${cuando}: HTTP ${r.estado} ${r.texto}`);
      const { rows: [c] } = await e.pool.query('SELECT role, is_active FROM users WHERE id=$1', [d.id]); comprobar(c.role === 'delivery' && c.is_active, `${cuando}: la cuenta cambio`);
    };
    await rechazan('asignado'); ok(await rol('delivery')); ok(await q.reparto('PATCH', `/api/delivery/mark-delivering/${o.id}`, {})); await rechazan('en camino');
    await llevarA(e, q, o, 'delivered', ['delivered']); ok(await activo(false)); ok(await activo(true)); ok(await rol('customer'));
    return [true, 'ok'];
  }],
  ['D14', 'Reembolsar y entregar a la vez: nunca queda entregado y devuelto', async (e) => {
    const q = await equipo(e); const { l, u, admin } = q; const finales = new Set();
    for (let i = 0; i < 16; i++) {
      const o = await pedirA(u, l, { payment_method: 'card', tip: 2 }); const { payment } = ok(await pagar(u, o), 201); await llevarA(e, q, o, 'delivering'); const { delivery_pin: pin } = await fila(e, o.id);
      const [r, x] = await Promise.all([T.pausa(i % 2 ? i * 2 : 0).then(() => admin('POST', `/api/payments/${payment.id}/refund`, {})), T.pausa(i % 2 ? 0 : i).then(() => q.reparto('PATCH', `/api/delivery/confirm-delivery/${o.id}`, { pin }))]);
      const f = await fila(e, o.id); const final = `${f.status}/${f.payment_status}/${(await pagos(e, o.id))[0].status}`; finales.add(final);
      comprobar(['delivered/completed/completed', 'cancelled/refunded/refunded'].includes(final), `intento ${i}: ${final} (HTTP ${r.estado} y ${x.estado})`);
      comprobar((r.estado === 200) === (f.status === 'cancelled') && (x.estado === 200) === (f.status === 'delivered'), `intento ${i}: ${final}, pero respondio ${r.estado} y ${x.estado}`);
    }
    // Uno detras de otro: ya entregado no se devuelve, ya devuelto no se entrega
    const o = await pedirA(u, l, { payment_method: 'card' }); const { payment } = ok(await pagar(u, o), 201); await llevarA(e, q, o, 'delivered'); ok(await admin('POST', `/api/payments/${payment.id}/refund`, {}), 400); comprobar((await pagos(e, o.id))[0].status === 'completed', 'devolvio un pedido entregado');
    return [true, [...finales].join(' y ')];
  }],
  ['D15', 'La primera compra es una: dos cupones distintos a la vez no descuentan los dos', async (e) => {
    const { l } = await equipo(e); const cupones = [await crearCupon(e), await crearCupon(e)]; await e.pool.query("UPDATE coupons SET trigger_type='first_purchase' WHERE id = ANY($1)", [cupones.map((c) => c.id)]);
    for (let i = 0; i < 8; i++) {
      const u = await crearUsuario(e); const r = await Promise.all(cupones.map((c) => como(u)('POST', '/api/orders', pedidoDe(l.producto, { couponId: c.id }))));
      comprobar(r.map((x) => x.estado).sort().join() === '201,400', `intento ${i}: ${r.map((x) => x.estado)}`);
    }
    return [true, 'ok'];
  }],
  ['D16', 'El medio centavo sube, tambien cuando el numero no es exacto en binario', async (e) => {
    const { l, u } = await equipo(e); // 13,70 al 15 % son 2,055 de IVA
    for (const [precio, iva, comision] of [[13.7, 2.06, 2.74], [1.1, 0.17, 0.22], [4.1, 0.62, 0.82], [8.7, 1.31, 1.74]]) {
      await e.pool.query('UPDATE products SET price=$2 WHERE id=$1', [l.producto.id, precio]); const f = await fila(e, (await pedirA(u, l)).id);
      comprobar(Number(f.tax) === iva && Number(f.commission_amount) === comision, `${precio}: IVA ${f.tax}, comision ${f.commission_amount}`);
    }
    return [true, 'ok'];
  }],
  ['D17', 'Un correo por pedido: el comprobante con su PDF al entregar o retirar, y el del dinero al cancelar', async (e) => {
    const q = await equipo(e); const { l, u, cliente, admin, local, reparto } = q; const cupon = await crearCupon(e, { value: 20 });
    const extra = (await e.bases.menu.query("INSERT INTO product_extras (product_id,name,price) VALUES ($1,'Queso extra',1.50) RETURNING id", [l.producto.id])).rows[0].id;
    const correos = async (veces) => { for (let i = 0; i < 40; i++) { const c = await T.correosDe(e, u.email); if (c.length >= veces) return c; } return T.correosDe(e, u.email); };
    const o = await pedirA(u, l, { items: [{ product_id: l.producto.id, quantity: 2, extras: [extra] }], couponId: cupon.id, tip: 1, delivery_address: { street: 'Av. Quito 1', city: 'Loja', reference: 'Porton verde' } });
    const pdf = (quien, id) => quien('GET', `/api/orders/${id}/summary.pdf`);
    ok(await pdf(cliente, o.id), 404); await llevarA(e, q, o, 'delivering'); comprobar((await T.correosDe(e, u.email)).length === 0, 'salio un correo antes de entregar');
    ok(await reparto('PATCH', `/api/delivery/confirm-delivery/${o.id}`, { pin: (await fila(e, o.id)).delivery_pin }));
    const [c] = await correos(1); const dice = ['Restaurante', '2 x Producto: $23.00', '+ Queso extra $1.50', 'Subtotal: $23.00', `Descuento (${cupon.code}): -$4.60`, 'IVA (15 %): $2.76', 'Envío: $2.50', 'Propina para el repartidor: $1.00', 'Total: $24.66', 'Efectivo', 'Av. Quito 1, Loja', 'Porton verde', 'Entregado:', 'no tiene validez tributaria', l.name];
    const faltan = dice.filter((x) => !c.texto.includes(x)); comprobar(!faltan.length && /Comprobante/.test(c.asunto), `al comprobante le falta: ${faltan}`);
    comprobar(c.adjuntos.length === 1 && c.adjuntos[0].endsWith('.pdf') && require('fs').readFileSync(require('path').join(e.correos, c.adjuntos[0])).subarray(0, 5).toString() === '%PDF-', 'sin su PDF');
    // El PDF se descarga con los permisos del pedido
    const mio = await pdf(cliente, o.id); comprobar(mio.estado === 200 && mio.texto.startsWith('%PDF-') && mio.cabeceras.get('content-type') === 'application/pdf' && /attachment.*comprobante/.test(mio.cabeceras.get('content-disposition')), 'el cliente no lo descarga');
    ok(await pdf(admin, o.id)); for (const otro of [como(await crearUsuario(e)), local, reparto]) ok(await pdf(otro, o.id), 404); ok(await pedir('GET', `/api/orders/${o.id}/summary.pdf`), 401);
    // Retiro: sin envio ni direccion del cliente
    const r = await pedirA(u, l, { fulfillment: 'pickup', delivery_address: undefined }); await llevarA(e, q, r, 'ready'); ok(await local('POST', `/api/restaurant/orders/${r.id}/deliver`, { pin: (await fila(e, r.id)).delivery_pin }));
    const retiro = (await correos(2)).find((m) => m.texto.includes(`#${r.id.slice(0, 8).toUpperCase()}`)); comprobar(retiro && /Retiro en el local/.test(retiro.texto) && /Retirado:/.test(retiro.texto) && !/Envío|Dirección de entrega/.test(retiro.texto), 'el del retiro no es correcto');
    // Cancelado con tarjeta: el motivo y el reembolso
    const t = await pedirA(u, l, { payment_method: 'card' }); ok(await pagar(u, t), 201); ok(await local('POST', `/api/restaurant/orders/${t.id}/reject`, { reason: 'Se acabó el arroz' }));
    const cancelado = (await correos(3)).find((m) => /cancelado/i.test(m.asunto)); comprobar(cancelado?.texto.includes('Se acabó el arroz') && /Te devolvimos \$14\.00/.test(cancelado.texto) && !cancelado.adjuntos.length, 'el de cancelacion no es correcto');
    // Transferencia cancelada: lo que se revisara, y despues la devolucion
    const x = await pedirA(u, l, { payment_method: 'transfer' }); ok(await T.subirComprobante(x, u), 201); ok(await cliente('PATCH', `/api/orders/${x.id}/cancel`)); await correos(4); ok(await admin('POST', `/api/admin/orders/${x.id}/refund`, { result: 'returned' }));
    const todos = await correos(5); comprobar(todos.some((m) => /Devolución realizada/.test(m.asunto) && m.texto.includes('$14.00')), 'falta el de la devolucion'); comprobar(todos.length === 5, `${todos.length} correos`);
    return [true, '5 correos en 4 pedidos, PDF solo para su cliente y el administrador'];
  }],
];

module.exports = { pedidos, equipo, llevarA, pedirA, pagar, fila, poner, en };
