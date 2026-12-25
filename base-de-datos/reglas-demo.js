// Uso:  node base-de-datos/reglas-demo.js   -> comprueba que la actividad de ejemplo sea coherente. Solo lee
// demo.js las comprueba antes de guardar y las pruebas también las usan. Cada regla dice cuántas filas revisó y cuáles fallan.
// Las marcadas "recién creada" dejan de cumplirse solas con los días: los pedidos en curso avanzan o se cancelan.
process.env.TZ = 'America/Guayaquil';
const path = require('path');
const C = require('./comun');
const { NUESTRO, marcada, deAcceso } = require('./demostracion/nuestro');
const { SEMANAS, inicioDelDia, semanaDe, MARCA_ACCESO, MIN, HORA, DIA } = require('./demostracion/generar');
const T = require('./demostracion/textos');
const { calcularCobro } = require(path.join(C.RAIZ, 'backend/ms3-pedidos/src/servicios/precios'));
const { abiertoA, motivoSinProgramar } = require(path.join(C.RAIZ, 'backend/ms2-menu/src/servicios/horarios'));

const cent = (n) => Math.round(Number(n) * 100);
const suma = (lista, de) => lista.reduce((s, x) => s + de(x), 0);
const media = (lista) => suma(lista, Number) / lista.length;
const FECHA = /^\d{4}-\d\d-\d\dT/;
/** Una fila con sus fechas en milisegundos. */
const enNumeros = (fila) => Object.fromEntries(Object.entries(fila).map(([k, v]) => [k, typeof v === 'string' && FECHA.test(v) ? new Date(v).getTime() : v]));
const agrupar = (lista, clave) => { const m = new Map(); for (const x of lista) { const k = x[clave]; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };

const leer = async (clientes) => {
  const d = {};
  for (const parte of C.PARTES) {
    for (const [tabla, cuales] of Object.entries(NUESTRO[parte])) d[`${parte === 'pagos' && tabla === 'pending_events' ? 'pagos_' : ''}${tabla}`] = (await clientes[parte].query(`SELECT to_jsonb(t) AS f FROM ${tabla} t WHERE ${cuales}`)).rows.map((r) => enNumeros(r.f));
  }
  const todo = async (parte, consulta) => (await clientes[parte].query(consulta)).rows;
  d.accesos = (await todo('autenticacion', `SELECT to_jsonb(t) AS f FROM users t WHERE ${deAcceso('t.id')}`)).map((r) => enNumeros(r.f));
  d.cupones = await todo('pedidos', 'SELECT c.*, (SELECT COUNT(*)::int FROM coupon_usage u WHERE u.coupon_id = c.id) AS veces FROM coupons c');
  d.restaurantes = await todo('menu', 'SELECT * FROM restaurants');
  d.horas = await todo('menu', 'SELECT * FROM restaurant_hours');
  d.productos = await todo('menu', 'SELECT id, name, restaurant_id FROM products');
  d.semanas = (await todo('pedidos', `SELECT to_jsonb(s) AS f FROM settlements s WHERE EXISTS (SELECT 1 FROM orders o WHERE o.settlement_id = s.id AND ${marcada('o.id')})`)).map((r) => r.f);
  d.mezcladas = new Set((await todo('pedidos', `SELECT DISTINCT settlement_id AS id FROM orders o WHERE settlement_id IS NOT NULL AND NOT ${marcada('o.id')}`)).map((r) => r.id));
  return d;
};

/** @returns [{ regla, revisadas, fallos, reciente }] */
const comprobarReglas = async (clientes, { ahora = Date.now() } = {}) => {
  const d = await leer(clientes);
  const n = (id) => id.slice(0, 8).toUpperCase();
  const pedidos = d.orders; const porId = new Map(pedidos.map((o) => [o.id, o]));
  const items = agrupar(d.order_items, 'order_id'); const extras = agrupar(d.order_item_extras, 'order_item_id');
  const local = new Map(d.restaurantes.map((r) => [r.id, { ...r, horas: d.horas.filter((h) => h.restaurant_id === r.id) }]));
  const cuentas = new Map([...d.users, ...d.accesos].map((u) => [u.id, u]));
  const cupon = new Map(d.cupones.map((c) => [c.id, c]));
  const entregados = pedidos.filter((o) => o.status === 'delivered');
  const acceso = (rol) => d.accesos.find((u) => u.role === rol);
  const cliente = acceso('customer'); const repartidor = acceso('delivery'); const admin = acceso('admin');
  const EN_CURSO = ['pending', 'scheduled', 'placed', 'confirmed', 'preparing', 'ready', 'delivering'];
  const resultado = [];
  /** revisar(fila) devuelve por qué falla, o nada. */
  const regla = (nombre, filas, revisar, { reciente = false } = {}) => resultado.push({ regla: nombre, revisadas: filas.length, reciente, fallos: filas.flatMap((x) => { const mal = revisar(x); return mal ? [`${x.id ? `${n(String(x.id))}: ` : ''}${mal}`] : []; }) });
  /** Condiciones sueltas: [qué se espera, si se cumple] */
  const condiciones = (nombre, lista, opciones) => regla(nombre, lista, ([que, vale]) => (vale ? null : que), opciones);

  // ---------- Personas ----------
  regla('Personas: correo @deliveo.example, teléfono sin asignar y nombre que no se repite', [...cuentas.values()], (u) => (!u.email.endsWith('@deliveo.example') ? `correo ${u.email}`
    : u.phone && !u.phone.startsWith('0900') ? `teléfono ${u.phone}` : [...cuentas.values()].some((x) => x !== u && x.name === u.name) ? `se repite ${u.name}` : null));
  const pedidosDe = agrupar(pedidos, 'user_id');
  regla('Clientes: cada uno se registró antes de su primer pedido', [...pedidosDe.entries()], ([id, suyos]) => { const u = cuentas.get(id); return !u ? 'pedido de una cuenta que no existe' : u.created_at >= Math.min(...suyos.map((o) => o.created_at)) ? `${u.name} pidió antes de registrarse` : null; });
  const cuantos = [...pedidosDe.values()].map((l) => l.length);
  condiciones('Clientes: unos repiten seguido y otros pidieron una sola vez', [
    [`solo ${cuantos.filter((c) => c === 1).length} con un pedido`, cuantos.filter((c) => c === 1).length >= 4], [`solo ${cuantos.filter((c) => c >= 20).length} con 20 o más`, cuantos.filter((c) => c >= 20).length >= 5],
    ['no hay clientes intermedios', cuantos.filter((c) => c > 1 && c < 20).length >= 10], [`solo ${pedidosDe.size} clientes`, pedidosDe.size >= 40],
  ]);
  const primeras = d.users.filter((u) => u.role === 'customer').map((u) => u.created_at).sort((a, b) => a - b);
  condiciones('Clientes: se registran a lo largo de los tres meses', [['todos juntos', primeras.length > 0 && primeras[primeras.length - 1] - primeras[0] > 60 * DIA], ['nadie nuevo esta semana', primeras.some((x) => x > ahora - 7 * DIA)]], { reciente: true });
  const llevados = agrupar(pedidos.filter((o) => o.delivery_person_id), 'delivery_person_id');
  regla('Repartidores: existían antes de su primera entrega', [...llevados.entries()], ([id, suyos]) => { const u = cuentas.get(id); return !u || u.role !== 'delivery' ? 'no es un repartidor' : u.created_at >= Math.min(...suyos.map((o) => o.accepted_at)) ? `${u.name} entregó antes de registrarse` : null; });

  // ---------- Crecimiento ----------
  const inicio = inicioDelDia(Math.max(...pedidos.map((o) => o.created_at)) - SEMANAS * 7 * DIA);
  const porSemana = Array.from({ length: SEMANAS }, (_, i) => pedidos.filter((o) => o.created_at >= inicio + i * 7 * DIA && o.created_at < inicio + (i + 1) * 7 * DIA).length);
  const primero = media(porSemana.slice(0, 3)); const ultimo = media(porSemana.slice(-3));
  condiciones(`Actividad: crece poco a poco, con semanas mejores y peores (${porSemana.join(', ')})`, [
    ['no crece lo suficiente', ultimo > primero * 1.7], ['crece demasiado', ultimo < primero * 4], ['sube siempre, sin altibajos', porSemana.some((x, i) => i > 0 && x < porSemana[i - 1])],
    ['da un salto entre dos semanas', porSemana.every((x, i) => i === 0 || x < porSemana[i - 1] * 1.6)], [`solo ${pedidos.length} pedidos`, pedidos.length > 700],
  ]);

  // ---------- Horas ----------
  regla('Horas: pedido, aceptado, listo, asignado, recogido y entregado van en orden, y ninguna es futura', pedidos, (o) => {
    const pasos = [o.created_at, o.payment_method === 'cash' ? null : o.payment_confirmed_at, o.placed_at, o.preparing_at, o.ready_at, o.accepted_at, o.picked_up_at, o.delivered_at].filter((x) => x != null);
    if (pasos.some((x, i) => i > 0 && x < pasos[i - 1])) return 'fuera de orden';
    return pasos.some((x) => x > ahora) ? 'en el futuro' : null;
  });
  regla('Horas: el historial de cada pedido va en orden y termina en su estado', pedidos, (o) => {
    const suyo = d.order_status_history.filter((h) => h.order_id === o.id).sort((a, b) => a.created_at - b.created_at);
    if (suyo.length === 0) return ['pending'].includes(o.status) ? null : 'sin historial';
    const ORDEN = ['scheduled', 'placed', 'preparing', 'ready', 'delivering', 'delivered', 'cancelled'];
    if (suyo.some((h, i) => i > 0 && ORDEN.indexOf(h.status) <= ORDEN.indexOf(suyo[i - 1].status))) return 'pasos desordenados';
    return suyo[suyo.length - 1].status !== o.status ? `termina en ${suyo[suyo.length - 1].status}` : null;
  });
  const minutos = (a, b) => (b - a) / MIN;
  regla('Cocina: tarda entre 7 minutos y hora y tres cuartos', pedidos.filter((o) => o.ready_at && !o.scheduled_for), (o) => { const m = minutos(o.preparing_at, o.ready_at); return m < 7 || m > 105 ? `${Math.round(m)} minutos` : null; });
  regla('Entrega: de 10 a 40 minutos desde que se recoge', entregados.filter((o) => o.fulfillment === 'delivery'), (o) => { const m = minutos(o.picked_up_at, o.delivered_at); return m < 10 || m > 40 ? `${Math.round(m)} minutos` : null; });
  regla('Repartidores: nunca llevan dos entregas a la vez', [...llevados.entries()], ([id, suyos]) => {
    const enOrden = [...suyos].sort((a, b) => a.accepted_at - b.accepted_at);
    const choca = enOrden.find((o, i) => i > 0 && o.accepted_at < (enOrden[i - 1].delivered_at ?? Infinity));
    return choca ? `${cuentas.get(id)?.name}: ${n(choca.id)}` : null;
  });
  regla('Horario: el restaurante estaba abierto cuando le llegó el pedido', pedidos.filter((o) => o.placed_at), (o) => (abiertoA(local.get(o.restaurant_id).horas, o.placed_at, new Date(o.placed_at)) ? null : 'cerrado'));

  // ---------- Dinero ----------
  regla('Dinero: cada pedido cobra lo que suman sus platos y extras, con el mismo cálculo de la app', pedidos, (o) => {
    const suyos = items.get(o.id) ?? [];
    if (suyos.length === 0) return 'sin platos';
    if (suyos.some((i) => cent(i.subtotal) !== (cent(i.unit_price) + suma(extras.get(i.id) ?? [], (x) => cent(x.price))) * i.quantity)) return 'un plato no suma';
    if (cent(o.subtotal) !== suma(suyos, (i) => cent(i.subtotal))) return 'el subtotal no suma';
    const c = o.coupon_id && cupon.get(o.coupon_id);
    const x = calcularCobro({ subtotal: Number(o.subtotal), restaurante: { delivery_fee: Number(o.courier_fee), tax_rate: Number(o.tax_rate), commission_rate: Number(o.commission_rate) }, retiro: o.fulfillment === 'pickup',
      ...(c && { cupon: { descuento: Number(o.discount_amount), envioGratis: c.type === 'free_shipping', pagadoPor: o.coupon_funded_by } }), propina: Number(o.tip_amount) });
    return cent(x.total) !== cent(o.total) || cent(x.paraRestaurante) !== cent(o.restaurant_payout) || cent(x.paraPlataforma) !== cent(o.platform_net) ? 'no coincide con la app' : null;
  });
  const cobros = agrupar(d.payments.filter((p) => p.kind === 'order' && p.status !== 'failed'), 'order_id');
  const ESTADO = { completed: ['completed'], pending: ['pending'], refunded: ['refunded'], refund_pending: ['refund_pending'], refund_review: ['refund_pending', 'refund_review'] };
  regla('Pagos: cada pedido tiene su cobro, por su total y en el mismo estado', pedidos.filter((o) => !(o.payment_method === 'transfer' && !o.payment_confirmed_at)), (o) => {
    const suyos = cobros.get(o.id) ?? [];
    return suyos.length !== 1 ? `${suyos.length} cobros` : cent(suyos[0].amount) !== cent(o.total) ? 'otro monto' : !ESTADO[o.payment_status]?.includes(suyos[0].status) ? `${o.payment_status} y ${suyos[0].status}` : o.status === 'delivered' && o.payment_status !== 'completed' ? 'entregado sin pagar' : null;
  });
  const anterior = semanaDe(ahora - 5 * MIN);
  regla('Liquidaciones: cada semana terminada suma exactamente sus pedidos', d.semanas.filter((s) => !d.mezcladas.has(s.id)), (s) => {
    const suyos = pedidos.filter((o) => o.settlement_id === s.id);
    return suyos.length !== s.orders_count ? 'otra cantidad de pedidos' : cent(s.payout) !== suma(suyos, (o) => cent(o.restaurant_payout)) ? 'no suma' : suyos.some((o) => semanaDe(o.delivered_at) !== s.week_start || o.restaurant_id !== s.restaurant_id) ? 'pedidos de otra semana' : null;
  });
  regla('Liquidaciones: ningún pedido de semanas pasadas quedó fuera', entregados.filter((o) => semanaDe(o.delivered_at) < anterior), (o) => (o.settlement_id ? null : 'sin liquidar'), { reciente: true });
  regla('Efectivo: cada recibo suma lo que el repartidor cobró, menos lo suyo', d.courier_cash_receipts, (r) => {
    const suyos = pedidos.filter((o) => o.cash_receipt_id === r.id);
    return suyos.length !== r.orders_count || cent(r.amount) !== suma(suyos, (o) => cent(o.total) - cent(o.courier_fee) - cent(o.tip_amount)) || suyos.some((o) => o.delivery_person_id !== r.courier_id || o.payment_method !== 'cash' || o.delivered_at > r.created_at) ? 'no cuadra' : null;
  });

  // ---------- Cupones ----------
  const usosAntes = new Map();
  regla('Cupones: se usaron solo cuando valían (restaurante, día, mínimo, usos y primera compra)', [...pedidos].sort((a, b) => a.created_at - b.created_at).filter((o) => o.coupon_id), (o) => {
    const c = cupon.get(o.coupon_id); const dia = new Date(o.created_at).getDay(); const llave = `${c?.id}|${o.user_id}`;
    if (!c) return 'no existe';
    usosAntes.set(llave, (usosAntes.get(llave) ?? 0) + 1);
    if (c.restaurant_id && c.restaurant_id !== o.restaurant_id) return 'de otro restaurante';
    if ((c.day_of_week !== null && c.day_of_week !== dia) || (c.is_weekend_only && dia !== 0 && dia !== 6)) return 'otro día';
    if (cent(o.subtotal) < cent(c.min_amount ?? 0)) return 'no llega al mínimo';
    if (usosAntes.get(llave) > c.max_uses_per_user) return 'más usos de los que permite';
    if (c.trigger_type === 'first_purchase' && pedidos.some((x) => x.user_id === o.user_id && x.created_at < o.created_at)) return 'no es su primera compra';
    return !d.coupon_usage.some((u) => u.order_id === o.id && u.coupon_id === c.id) ? 'sin su uso anotado' : null;
  });
  regla('Cupones: el contador de usos es el real y no pasa del máximo', d.cupones, (c) => (c.current_uses !== c.veces ? `dice ${c.current_uses} y son ${c.veces}` : c.max_uses_total !== null && c.veces > c.max_uses_total ? 'pasa del máximo' : null));

  // ---------- Reseñas ----------
  const nombres = (o) => (items.get(o.id) ?? []).map((i) => i.product_name);
  const tardo = (o) => minutos(o.created_at, o.delivered_at);
  regla('Reseñas: de un pedido entregado, de quien lo pidió, después de recibirlo, y la respuesta después de la reseña', d.reviews, (r) => {
    const o = porId.get(r.order_id);
    return !o || o.status !== 'delivered' || o.user_id !== r.user_id || o.restaurant_id !== r.restaurant_id || (o.delivery_person_id ?? null) !== r.delivery_person_id ? 'no corresponde a su pedido'
      : r.created_at <= o.delivered_at || r.created_at > ahora ? 'fuera de hora' : Boolean(r.reply) !== Boolean(r.replied_at) || (r.reply && (r.replied_at <= r.created_at || r.replied_at > ahora)) ? 'respuesta fuera de hora' : null;
  });
  regla('Reseñas: los platos calificados son de ese pedido', d.review_products, (p) => { const o = porId.get(d.reviews.find((r) => r.id === p.review_id)?.order_id); return o && (items.get(o.id) ?? []).some((i) => i.product_id === p.product_id) ? null : p.product_name; });
  const textos = d.reviews.flatMap((r) => [r.comment, r.reply]).filter(Boolean).concat(d.order_issues.map((i) => i.description));
  const vistos = new Map(); textos.forEach((t) => vistos.set(t, (vistos.get(t) ?? 0) + 1));
  regla('Textos: ninguna reseña, respuesta ni reclamo se repite', [...vistos.entries()], ([t, veces]) => (veces > 1 ? `«${t}» ${veces} veces` : null));
  const plantilla = (frase) => new RegExp(frase.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{min}', '(\\d+)'));
  const FRASES = [
    ...Object.entries(T.DE_PLATOS).flatMap(([plato, { bien, mal }]) => [...bien.map((f) => [f, (r, o) => (!nombres(o).includes(plato) ? `habla de ${plato}` : r.restaurant_rating < 4 ? 'elogia con pocas estrellas' : null)]), ...mal.map((f) => [f, (r, o) => (!nombres(o).includes(plato) ? `habla de ${plato}` : r.restaurant_rating > 3 ? 'se queja con muchas estrellas' : null)])]),
    ...T.DEMORA.fuerte.map((f) => [f, (r, o) => (tardo(o) < 59 ? `se queja de ${Math.round(tardo(o))} minutos` : r.restaurant_rating > 2 ? 'queja fuerte con muchas estrellas' : null)]),
    ...T.DEMORA.suave.map((f) => [f, (r, o) => (tardo(o) < 25 && !o.scheduled_for ? `se queja de ${Math.round(tardo(o))} minutos` : null)]),
    ...T.RAPIDO.map((f) => [f, (r, o) => (tardo(o) > 41 || r.restaurant_rating < 4 ? 'no fue rápido' : null)]),
    ...T.RETIRO.map((f) => [f, (r, o) => (o.fulfillment !== 'pickup' ? 'no fue un retiro' : null)]),
    ...[1, 2, 3].flatMap((nota) => T.GENERALES[nota].map((f) => [f, (r) => (r.restaurant_rating !== nota ? `es de ${nota} estrellas` : null)])),
    ...[4, 5].flatMap((nota) => T.GENERALES[nota].map((f) => [f, (r) => (r.restaurant_rating < 4 ? 'elogia con pocas estrellas' : null)])),
  ].map(([f, vale]) => [plantilla(f), vale]);
  regla('Reseñas: el texto concuerda con las estrellas, los platos y lo que tardó', d.reviews.filter((r) => r.comment && porId.get(r.order_id)), (r) => {
    const o = porId.get(r.order_id);
    for (const [forma, vale] of FRASES) {
      const dice = forma.exec(r.comment);
      if (!dice) continue;
      const mal = vale(r, o) ?? (dice[1] && Math.abs(Number(dice[1]) - tardo(o)) > 1 ? `dice ${dice[1]} minutos y fueron ${Math.round(tardo(o))}` : null);
      if (mal) return `«${r.comment}» ${mal}`;
    }
    return null;
  });
  regla('Reseñas: hay de una a cinco estrellas', [1, 2, 3, 4, 5], (nota) => (d.reviews.some((r) => r.restaurant_rating === nota) ? null : `ninguna de ${nota}`));
  const conPromedio = [
    ...[...agrupar(pedidos, 'restaurant_id').keys()].map((id) => [local.get(id).name, d.reviews.filter((r) => r.restaurant_id === id).map((r) => r.restaurant_rating)]),
    ...[...d.users, ...d.accesos].filter((u) => u.role === 'delivery').map((u) => [u.name, d.reviews.filter((r) => r.delivery_person_id === u.id && r.courier_rating).map((r) => r.courier_rating)]),
  ];
  const promedios = conPromedio.map(([nombre, notas]) => `${nombre} ${notas.length > 0 ? media(notas).toFixed(1) : 'sin notas'}`).join(', ');
  regla(`Calificaciones: cada restaurante y repartidor tiene la suya, entre 3,8 y 4,8 (${promedios})`, conPromedio, ([nombre, notas]) => (notas.length < 4 ? `${nombre}: solo ${notas.length}` : media(notas) < 3.75 || media(notas) >= 4.85 ? `${nombre}: ${media(notas).toFixed(2)}` : notas.every((x) => x === 5) ? `${nombre}: todas de cinco` : null));
  condiciones('Calificaciones: no son todas iguales', [['promedios repetidos', new Set(conPromedio.map(([, notas]) => media(notas).toFixed(2))).size >= Math.ceil(conPromedio.length * 0.6)]]);

  // ---------- Reclamos ----------
  regla('Reclamos: hasta 48 horas después de recibirlo, nombran algo de ese pedido y su reseña no es de cinco estrellas', d.order_issues, (i) => {
    const o = porId.get(i.order_id); const r = d.reviews.find((x) => x.order_id === i.order_id);
    if (o.status !== 'delivered' || i.created_at <= o.delivered_at || i.created_at > o.delivered_at + 48 * HORA || i.created_at > ahora || o.user_id !== i.user_id) return 'fuera de plazo o de otro pedido';
    if (!nombres(o).some((x) => i.description.includes(x.replace(/ \(.*/, '')))) return `no nombra un plato: ${i.description}`;
    const extra = /"(.+)"/.exec(i.description);
    if (extra && !(items.get(o.id) ?? []).some((x) => (extras.get(x.id) ?? []).some((y) => y.name === extra[1]))) return 'nombra un extra que no pidió';
    return r?.restaurant_rating === 5 ? 'con cinco estrellas' : null;
  });
  regla('Reclamos: los aprobados tienen su cupón, los rechazados su explicación y los abiertos nada', d.order_issues, (i) => {
    const c = i.coupon_id && cupon.get(i.coupon_id);
    if (i.status === 'open') return i.resolution || i.resolved_at ? 'abierto con respuesta' : null;
    if (!i.resolution || !(i.resolved_at > i.created_at) || i.resolved_at > ahora) return 'sin respuesta o fuera de hora';
    return i.status === 'approved' && !(c && c.user_id === i.user_id && cent(c.value) > 0 && cent(c.value) <= cent(porId.get(i.order_id).total)) ? 'cupón que no corresponde' : null;
  });
  condiciones('Reclamos: los hay abiertos, aprobados y rechazados', ['open', 'approved', 'rejected'].map((e) => [`ninguno ${e}`, d.order_issues.some((i) => i.status === e)]), { reciente: true });

  // ---------- Que se pueda pedir y completar un pedido nuevo ----------
  const enCurso = pedidos.filter((o) => EN_CURSO.includes(o.status));
  regla('En curso: los que un repartidor puede tomar van a la puerta, pagados con tarjeta y sin PIN', enCurso.filter((o) => o.status !== 'pending' && !o.delivery_person_id), (o) => (o.fulfillment === 'delivery' && o.delivery_option === 'door' && o.payment_method === 'card' && o.payment_status === 'completed' && !o.delivery_pin ? null : 'pediría un PIN que nadie tiene'));
  regla('En curso: ninguno es del cliente ni del repartidor de demostración, y ninguno espera respuesta del restaurante', enCurso, (o) => (o.user_id === cliente?.id || (repartidor && o.delivery_person_id === repartidor.id) ? 'de una cuenta de demostración' : o.status === 'placed' ? 'esperando al restaurante' : null), { reciente: true });
  regla('Programados: de dos a seis días después y a una hora que acepta la app', enCurso.filter((o) => o.status === 'scheduled'), (o) => { const r = local.get(o.restaurant_id); return o.scheduled_for < ahora + 2 * DIA - HORA || o.scheduled_for > ahora + 6 * DIA ? 'otra fecha' : motivoSinProgramar(r, r.horas, o.scheduled_for, new Date(o.created_at)); }, { reciente: true });
  condiciones('En curso: los hay en cocina, listos, en camino y programados', ['preparing', 'ready', 'delivering', 'scheduled'].map((e) => [`ninguno ${e}`, pedidos.some((o) => o.status === e)]), { reciente: true });
  condiciones('Servicios: nada pendiente de enviar', [['eventos por enviar', d.pending_events.length + d.pagos_pending_events.length + d.order_events.length === 0]], { reciente: true });

  // ---------- Ninguna pantalla vacía ----------
  const tiene = (tabla, id, minimo, columna = 'user_id') => d[tabla].filter((x) => x[columna] === id).length >= minimo;
  regla('Pantallas de cada restaurante: programados, entregados, cancelados, reseñas con respuesta, liquidaciones pagadas y por pagar', [...new Set(pedidos.map((o) => o.restaurant_id))], (id) => {
    const suyos = pedidos.filter((o) => o.restaurant_id === id); const semanas = d.semanas.filter((s) => s.restaurant_id === id);
    const falta = [['programados', suyos.some((o) => o.status === 'scheduled')], ['cancelados', suyos.some((o) => o.status === 'cancelled')], ['reseñas', d.reviews.filter((r) => r.restaurant_id === id && r.comment).length >= 8], ['respuestas', d.reviews.some((r) => r.restaurant_id === id && r.reply)],
      ['liquidaciones pagadas', semanas.some((s) => s.status === 'paid')], ['liquidaciones por pagar', semanas.some((s) => s.status === 'pending')], ['favoritos del público', suyos.length > 60]].filter(([, vale]) => !vale).map(([que]) => que);
    const cuenta = d.accesos.find((u) => u.restaurant_id === id);
    if (cuenta && !tiene('notifications', cuenta.id, 3)) falta.push('notificaciones');
    return falta.length > 0 ? `${local.get(id).name} sin ${falta.join(', ')}` : null;
  }, { reciente: true });
  if (cliente) {
    const suyos = pedidos.filter((o) => o.user_id === cliente.id); const avisos = d.notifications.filter((x) => x.user_id === cliente.id); const suyo = d.order_issues.find((i) => i.user_id === cliente.id);
    const porCalificar = suyos.filter((o) => o.status === 'delivered' && !d.reviews.some((r) => r.order_id === o.id) && !d.order_issues.some((i) => i.order_id === o.id) && o.delivered_at > ahora - 48 * HORA);
    condiciones('Pantallas del cliente de demostración', [['pocos pedidos', suyos.length >= 8], ['sin favoritos', tiene('favorites', cliente.id, 3)], ['sin direcciones', tiene('addresses', cliente.id, 3)], ['sin tarjetas', tiene('saved_cards', cliente.id, 1)],
      ['sin reseñas', tiene('reviews', cliente.id, 3)], ['sin reclamo resuelto', suyo?.status === 'approved'], ['su cupón ya no vale', suyo && cupon.get(suyo.coupon_id)?.veces === 0 && new Date(cupon.get(suyo.coupon_id).valid_until) > ahora],
      ['sin notificaciones leídas y sin leer', avisos.some((a) => a.is_read) && avisos.some((a) => !a.is_read)], ['nada reciente por calificar', porCalificar.length > 0]], { reciente: true });
  }
  if (repartidor) {
    const suyos = llevados.get(repartidor.id) ?? []; const ganado = suyos.filter((o) => o.status === 'delivered');
    condiciones('Pantallas del repartidor de demostración', [['pocas entregas', ganado.length >= 20], ['nada hoy', new Date(ahora).getHours() < 3 || ganado.some((o) => o.delivered_at >= inicioDelDia(ahora))], ['sin efectivo por entregar', ganado.some((o) => o.payment_method === 'cash' && !o.cash_receipt_id)],
      ['sin recibos', tiene('courier_cash_receipts', repartidor.id, 2, 'courier_id')], ['sin notificaciones', tiene('notifications', repartidor.id, 2)], ['nada disponible', pedidos.some((o) => o.status === 'ready' && !o.delivery_person_id)]], { reciente: true });
  }
  if (admin) {
    condiciones('Pantallas del administrador', [['sin notificaciones', tiene('notifications', admin.id, 5)], ['sin devoluciones por hacer', pedidos.some((o) => o.payment_status === 'refund_pending')], ['sin transferencias por confirmar', pedidos.some((o) => o.status === 'pending' && o.payment_method === 'transfer')],
      ['sin liquidaciones por pagar', d.semanas.some((s) => s.status === 'pending')]], { reciente: true });
  }
  condiciones('Cuentas de demostración: una por rol, y un solo administrador', [['más de una por rol', ['customer', 'delivery', 'admin'].every((rol) => d.accesos.filter((u) => u.role === rol).length <= 1)], ['identificador equivocado', d.accesos.every((u) => u.id.endsWith(MARCA_ACCESO))]]);
  return resultado;
};

async function principal() {
  const clientes = {};
  try {
    for (const parte of C.PARTES) clientes[parte] = await C.conectar(C.urlDeParte(parte), { soloLectura: true });
    const { rows: [{ hay }] } = await clientes.pedidos.query(`SELECT EXISTS (SELECT 1 FROM orders WHERE ${marcada('id')}) AS hay`);
    if (!hay) throw new Error('no hay actividad de ejemplo. Créala con: node base-de-datos/demo.js');
    const reglas = await comprobarReglas(clientes);
    for (const r of reglas) {
      console.log(`${r.fallos.length === 0 ? 'CUMPLE  ' : r.reciente ? 'CAMBIÓ  ' : 'NO CUMPLE'} ${r.regla}  [${r.revisadas} revisadas, ${r.fallos.length} fallan]`);
      r.fallos.slice(0, 5).forEach((f) => console.log(`           ${f}`));
    }
    const malas = reglas.filter((r) => r.fallos.length > 0 && !r.reciente);
    if (reglas.some((r) => r.fallos.length > 0 && r.reciente)) console.log('\nCAMBIÓ: se cumplía al crear los datos y avanzó con el uso o con los días. Se renueva con: node base-de-datos/demo.js');
    console.log(malas.length === 0 ? `\nTODO BIEN: ${reglas.length} reglas` : `\n${malas.length} REGLA(S) NO SE CUMPLEN`);
    if (malas.length > 0) process.exitCode = 1;
  } finally { await Promise.all(Object.values(clientes).map((c) => c.end())); }
}

module.exports = { comprobarReglas };
if (require.main === module) principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
