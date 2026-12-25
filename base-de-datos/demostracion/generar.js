// Inventa tres meses de actividad y la devuelve como filas, sin tocar ninguna base: de guardarlas se encarga demo.js.
// Con la misma semilla y la misma hora sale lo mismo. Los montos los calcula el mismo código que cobra en la app.
process.env.TZ = 'America/Guayaquil'; // antes de usar ninguna fecha: las horas son de Ecuador en cualquier computadora
const crypto = require('crypto');
const path = require('path');
const RAIZ = path.resolve(__dirname, '../..');
const { centavos, calcularCobro } = require(path.join(RAIZ, 'backend/ms3-pedidos/src/servicios/precios'));
const { MENSAJES, PARA_EL_RESTAURANTE, PARA_EL_ADMINISTRADOR } = require(path.join(RAIZ, 'backend/ms3-pedidos/src/servicios/mensajes'));
const { MINUTOS_PARA_ACEPTAR, MINUTOS_ANTES, MINUTOS_DE_REPARTO } = require(path.join(RAIZ, 'backend/ms3-pedidos/src/servicios/tiempos'));
const { abiertoA, motivoSinProgramar } = require(path.join(RAIZ, 'backend/ms2-menu/src/servicios/horarios'));
const P = require('./personas');
const T = require('./textos');

// Así se reconoce lo ficticio: el final de su identificador. Las cuentas para entrar llevan otro, porque --deshacer las conserva.
const MARCA = 'dec0de301e00';
const MARCA_ACCESO = 'dec0de301eac';
const nuevoId = (marca = MARCA) => crypto.randomUUID().slice(0, 24) + marca;

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
const SEMANAS = 13;
const NOTA_AUTOMATICA = 'Estado cambiado automáticamente por el sistema';
const numeroDe = (id) => id.slice(0, 8).toUpperCase();

/** Un instante como lo entiende PostgreSQL. Ecuador no cambia de hora: siempre está a cinco horas de UTC. */
const instante = (ms) => (ms == null ? null : new Date(ms - 5 * HORA).toISOString().replace('Z', '-05:00'));
const inicioDelDia = (ms) => new Date(ms).setHours(0, 0, 0, 0);
/** El lunes de esa semana, como lo guardan las liquidaciones: 2026-12-21. */
const semanaDe = (ms) => {
  const d = new Date(inicioDelDia(ms));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return instante(d.getTime()).slice(0, 10);
};

// ---------- Azar repetible ----------
const azarDe = (semilla) => {
  let a = semilla >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const entre = (minimo, maximo) => minimo + r() * (maximo - minimo);
  const pesado = (lista, peso) => {
    const pesos = lista.map(peso);
    let x = r() * pesos.reduce((s, p) => s + p, 0);
    return lista[pesos.findIndex((p) => (x -= p) < 0)] ?? lista.find((_, i) => pesos[i] > 0);
  };
  const mezclar = (lista) => lista.map((v) => [r(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
  return {
    r, entre, pesado, mezclar,
    entero: (minimo, maximo) => Math.floor(entre(minimo, maximo + 1)),
    si: (probabilidad) => r() < probabilidad,
    uno: (lista) => lista[Math.floor(r() * lista.length)],
  };
};

// ---------- Cómo es cada restaurante ----------
// "notas": qué parte de sus reseñas tiene de 1 a 5 estrellas. Uno que no esté en la lista usa los valores del final.
const CARACTER = {
  'La Esquina Naranja': { peso: 0.31, notas: [0.03, 0.05, 0.12, 0.29, 0.51] },
  'Palillo Cometa': { peso: 0.23, notas: [0.01, 0.03, 0.08, 0.21, 0.67] },
  'Brote Contento': { peso: 0.17, notas: [0, 0.01, 0.05, 0.17, 0.77] },
  'Limón Marinero': { peso: 0.15, notas: [0.04, 0.08, 0.14, 0.32, 0.42] },
  'Dulce Trasnoche': { peso: 0.14, notas: [0.01, 0.02, 0.06, 0.18, 0.73] },
};
const POR_DEFECTO = { peso: 0.15, notas: [0.02, 0.04, 0.1, 0.24, 0.6] };
const NOTAS_REPARTO = [
  [0, 0.01, 0.05, 0.15, 0.79], [0.02, 0.03, 0.1, 0.25, 0.6], [0.01, 0.02, 0.08, 0.21, 0.68], [0.03, 0.07, 0.14, 0.31, 0.45],
  [0, 0.02, 0.06, 0.2, 0.72], [0.02, 0.05, 0.12, 0.27, 0.54], [0.02, 0.06, 0.14, 0.34, 0.44], [0.01, 0.03, 0.1, 0.3, 0.56], [0, 0.02, 0.08, 0.24, 0.66],
];
const POR_HORA = [0.5, 0.3, 0.12, 0.05, 0.05, 0.05, 0.1, 0.4, 0.7, 0.8, 0.8, 1.3, 3, 3.2, 1.9, 1, 1, 1.3, 2.2, 3.4, 3.4, 2.4, 1.4, 0.8];
const POR_DIA = [1.2, 0.75, 0.8, 0.85, 0.95, 1.2, 1.35]; // el 0 es domingo
const EN_HORA_PICO = (h) => (h >= 12 && h < 14) || (h >= 19 && h < 21);
const FAVORITOS_DEL_PUBLICO = /Clásica|Bucket|Pepperoni|Chaulafán|Tallarín|Bowl|Ceviche de camarón|Encebollado|Torta|Waffle/;
const ES_BEBIDA = /^(Bebidas|Jugos|Café)$/;
const ES_POSTRE = /^Postres$/;
const EN_PLURAL = /^(Nuggets|Rollitos|Alitas)/;

/** Reparte "cuantas" notas según esa proporción, de la peor a la mejor. */
const repartirNotas = (cuantas, proporcion) => {
  const exactas = proporcion.map((p) => p * cuantas);
  const notas = exactas.map(Math.floor);
  const faltan = cuantas - notas.reduce((s, n) => s + n, 0);
  exactas.map((x, i) => [x - notas[i], i]).sort((a, b) => b[0] - a[0]).slice(0, faltan).forEach(([, i]) => { notas[i] += 1; });
  return notas.flatMap((n, i) => Array(n).fill(i + 1));
};

/**
 * @param ahora        hasta cuándo llega la actividad, en milisegundos
 * @param restaurantes de ms2-menu, con .horas y .productos (cada uno con .categoria y .extras), y los números como números
 * @param cupones      los que ya existen, para usarlos solo cuando valían
 * @param accesos      { cliente, repartidor, admin, locales: { restaurante: cuenta } }: { id } de cada cuenta que creó el guion, o nada
 * @param ocupadas     Set de "restaurante|lunes": semanas ya liquidadas con pedidos de otras personas, donde no se añade nada
 */
const generar = ({ ahora, semilla, restaurantes, cupones, accesos, ocupadas = new Set(), clave }) => {
  const A = azarDe(semilla);
  const inicio = inicioDelDia(ahora - SEMANAS * 7 * DIA);
  const filas = {
    users: [], addresses: [], coupons: [], courier_cash_receipts: [], orders: [], order_items: [], order_item_extras: [], order_status_history: [],
    coupon_usage: [], notifications: [], reviews: [], review_products: [], order_issues: [], payments: [], saved_cards: [], favorites: [],
  };
  const caracter = (r) => CARACTER[r.name] ?? POR_DEFECTO;
  const abre = (r, desde, hasta = desde) => abiertoA(r.horas, desde, new Date(desde)) && abiertoA(r.horas, hasta, new Date(desde));
  const libre = (r, t) => !ocupadas.has(`${r.id}|${semanaDe(t)}`) && !ocupadas.has(`${r.id}|${semanaDe(t + 5 * HORA)}`);

  // ---------- Personas ----------
  let telefono = 0;
  const crearPersona = (name, role, creada) => {
    const id = nuevoId();
    telefono += 1;
    filas.users.push({ id, email: P.correoDe(name), password_hash: clave, has_password: true, name, phone: `0900${String(482137 + telefono * 7919).padStart(6, '0')}`, role, is_active: true, created_at: creada, last_login: null });
    return filas.users[filas.users.length - 1];
  };
  const guardarDireccion = (user_id, [street, reference], creada, is_default = true) => {
    const d = { id: nuevoId(), user_id, street, city: 'Guayaquil', postal_code: '', reference, is_default, created_at: creada };
    filas.addresses.push(d);
    return d;
  };
  const PESO = { seguido: 5, amenudo: 2.1, devezencuando: 0.7, unavez: 0 };
  // Los primeros llegan casi al empezar; los demás, poco a poco. Los que pidieron una sola vez, en cualquier momento
  const llega = (tipo, i) => (tipo === 'unavez' ? (i < 2 ? A.entre(85, 89) : A.entre(4, 84)) // siempre hay alguien nuevo esta semana
     : tipo === 'seguido' ? (i < 6 ? A.entre(0, 3) : A.entre(4, 45)) : tipo === 'amenudo' ? (i < 5 ? A.entre(0, 6) : A.entre(6, 72)) : A.entre(3, 80));
  const clientes = Object.entries(P.CLIENTES).flatMap(([tipo, lista]) => lista.map(([nombre, calle, referencia], i) => ({
    nombre, tipo, direccion: [calle, referencia], llega: inicio + llega(tipo, i) * DIA, peso: PESO[tipo] * A.entre(0.75, 1.25), id: null, pedidos: [],
    gustos: new Map(A.mezclar(restaurantes).map((r, n) => [r.id, n < 2 ? 3 : 0.7])), platos: new Map(),
  }))).sort((a, b) => a.llega - b.llega);
  clientes[0].llega = inicio;

  const repartidores = P.REPARTIDORES.map(([nombre, dias]) => {
    const desde = ahora - dias * DIA;
    return { id: crearPersona(nombre, 'delivery', desde).id, nombre, desde: desde + 6 * HORA, libreDesde: 0, peso: 1, pedidos: [] };
  });
  const suyo = accesos.repartidor && { id: accesos.repartidor.id, nombre: P.ACCESOS.repartidor.nombre, desde: Math.max(inicio + 5 * DIA, 0), libreDesde: 0, peso: 0.9, pedidos: [] };
  if (suyo) repartidores.push(suyo);
  const demo = accesos.cliente && {
    nombre: P.ACCESOS.cliente.nombre, tipo: 'demo', id: accesos.cliente.id, pedidos: [], gustos: new Map(), platos: new Map(),
    direcciones: P.DIRECCIONES_DEL_CLIENTE.map((d, i) => guardarDireccion(accesos.cliente.id, d, inicio + (3 + i * 21) * DIA, i === 0)),
  };

  // ---------- Cuándo se pide, y en qué restaurante ----------
  const huecos = [];
  for (let s = 0; s < SEMANAS; s++) {
    // Crece de unos 40 a unos 110 pedidos por semana, con semanas mejores y peores
    const deLaSemana = (40 + (70 * s) / (SEMANAS - 1)) * (s % 3 === 1 ? A.entre(0.86, 0.95) : A.entre(0.97, 1.09));
    const sumaDias = POR_DIA.reduce((x, y) => x + y, 0);
    for (let d = 0; d < 7; d++) {
      const dia = inicio + (s * 7 + d) * DIA;
      const exacto = (deLaSemana * POR_DIA[new Date(dia).getDay()]) / sumaDias;
      for (let n = Math.floor(exacto) + (A.si(exacto % 1) ? 1 : 0); n > 0; n--) huecos.push(nuevoHueco(dia));
    }
  }
  function nuevoHueco(dia) {
    for (let intento = 0; intento < 60; intento++) {
      const r = A.pesado(restaurantes, (x) => caracter(x).peso);
      const h = A.pesado(POR_HORA.map((_, i) => i), (i) => (abre(r, dia + i * HORA) ? POR_HORA[i] : 0)) ?? 0;
      const t = dia + h * HORA + Math.floor(A.entre(0, 60)) * MIN + A.entero(0, 59) * 1000;
      if (abre(r, t, t + 25 * MIN) && libre(r, t)) return { t, r };
    }
    return null;
  }
  const DE_CERCA = 200 * MIN; // los últimos tienen que dar tiempo a que se entreguen
  const lista = huecos.filter((h) => h && h.t < ahora - 95 * MIN).sort((a, b) => a.t - b.t);
  lista.forEach((h) => { h.apuro = h.t > ahora - DE_CERCA; });

  // El repartidor de demostración siempre tiene entregas de hoy, si el día ya da para ello
  if (suyo) {
    const desde = Math.max(inicioDelDia(ahora) + MIN, ahora - 7 * HORA);
    const hasta = ahora - 95 * MIN;
    for (let i = 0; i < 3 && hasta > desde; i++) {
      const t = desde + ((hasta - desde) * (i + A.entre(0.1, 0.9))) / 3;
      const r = A.uno(restaurantes.filter((x) => abre(x, t, t + 25 * MIN) && libre(x, t)));
      if (r) lista.push({ t, r, apuro: true, para: suyo, metodo: i === 1 ? 'cash' : 'card' });
    }
    lista.sort((a, b) => a.t - b.t);
  }

  // ---------- Quién pide ----------
  // El cliente de demostración: uno cada seis días, más o menos, y el último de ayer o antes de ayer
  if (demo) {
    const cuantos = 15;
    for (let i = 0; i < cuantos; i++) {
      const objetivo = i === cuantos - 1 ? ahora - 26 * HORA : inicio + 4 * DIA + ((ahora - inicio - 9 * DIA) * i) / (cuantos - 2);
      const cerca = lista.filter((h) => !h.quien && !h.apuro && Math.abs(h.t - objetivo) < (i === cuantos - 1 ? 12 : 50) * HORA);
      const poco = (h) => demo.pedidos.filter((x) => x.r === h.r).length;
      const h = cerca.sort((a, b) => poco(a) - poco(b) || Math.abs(a.t - objetivo) - Math.abs(b.t - objetivo))[0];
      if (h) { h.quien = demo; demo.pedidos.push(h); }
    }
    demo.pedidos.sort((a, b) => a.t - b.t);
  }
  const pendientes = [...clientes];
  const puede = (c, t) => c.id && c.peso > 0 && (c.ultimo ?? 0) + 4 * HORA < t && c.pedidos.filter((h) => h.t > t - 7 * DIA).length < 6;
  const estrenar = (c, t) => {
    // La mayoría se registra al ir a pedir; algunos, un par de días antes
    const u = crearPersona(c.nombre, 'customer', t - (A.si(0.75) ? A.entre(4, 45) * MIN : A.entre(3, 50) * HORA));
    c.id = u.id;
    guardarDireccion(u.id, c.direccion, t + 30 * 1000);
  };
  for (const h of lista) {
    if (h.quien) continue;
    const candidatos = clientes.filter((c) => puede(c, h.t));
    if (pendientes.length > 0 && !h.apuro && (pendientes[0].llega <= h.t || candidatos.length === 0)) {
      h.quien = pendientes.shift();
      h.primero = true;
      estrenar(h.quien, h.t);
    } else if (candidatos.length > 0) h.quien = A.pesado(candidatos, (c) => c.peso * (c.gustos.get(h.r.id) ?? 1));
    else continue;
    h.quien.ultimo = h.t;
    h.quien.pedidos.push(h);
  }

  // ---------- Qué se pide ----------
  const extrasDe = (p) => (p.extras.length > 0 && A.si(0.34) ? A.mezclar(p.extras).slice(0, A.si(0.2) ? 2 : 1) : []);
  const elegirPlatos = (h) => {
    const { r, quien } = h;
    const principales = r.productos.filter((p) => !ES_BEBIDA.test(p.categoria) && !(ES_POSTRE.test(p.categoria) && r.productos.some((x) => !ES_BEBIDA.test(x.categoria) && !ES_POSTRE.test(x.categoria))));
    const popular = (p) => (FAVORITOS_DEL_PUBLICO.test(p.name) ? 2.4 : 1);
    if (!quien.platos.has(r.id)) quien.platos.set(r.id, A.pesado(principales, popular));
    const elegidos = new Map();
    const poner = (p, cantidad = 1) => { if (p && !elegidos.has(p.id)) elegidos.set(p.id, { producto: p, cantidad, extras: extrasDe(p) }); };
    poner(A.si(0.55) ? quien.platos.get(r.id) : A.pesado(principales, popular), A.si(0.16) && !/Combo/.test(quien.platos.get(r.id).name) ? 2 : 1);
    for (let n = A.pesado([0, 1, 2], (x) => [0.52, 0.34, 0.14][x]); n > 0; n--) poner(A.pesado(principales, popular));
    const bebidas = r.productos.filter((p) => ES_BEBIDA.test(p.categoria));
    if (bebidas.length > 0 && A.si(0.42)) poner(A.uno(bebidas), A.si(0.2) ? 2 : 1);
    const postres = r.productos.filter((p) => ES_POSTRE.test(p.categoria) && !principales.includes(p));
    if (postres.length > 0 && A.si(0.1)) poner(A.uno(postres));
    const subtotal = () => centavos([...elegidos.values()].reduce((s, i) => s + valorDe(i), 0));
    for (const p of A.mezclar(principales)) if (subtotal() < r.min_order) poner(p);
    if (subtotal() < r.min_order) [...elegidos.values()][0].cantidad += Math.ceil(r.min_order / [...elegidos.values()][0].producto.price);
    return { items: [...elegidos.values()], subtotal: subtotal() };
  };
  const unidad = (i) => centavos(i.producto.price + i.extras.reduce((s, x) => s + x.price, 0));
  const valorDe = (i) => centavos(unidad(i) * i.cantidad);

  // ---------- Cupones: las mismas reglas que servicios/reglas-cupon.js, con la fecha del pedido ----------
  const usos = new Map(); // "cupón|persona" -> veces
  const totalUsos = new Map();
  const cuponPara = (h, creado, subtotal, retiro) => {
    const { quien, r } = h;
    const fecha = new Date(creado);
    const usados = (c) => usos.get(`${c.id}|${quien.id}`) ?? 0;
    const validos = cupones.filter((c) => c.active && !c.user_id && (!c.restaurant_id || c.restaurant_id === r.id)
      && !(c.type === 'free_shipping' && retiro)
      && !(c.valid_from && new Date(c.valid_from) > fecha) && !(c.valid_until && new Date(c.valid_until) < fecha)
      && (c.day_of_week === null || c.day_of_week === fecha.getDay())
      && !(c.is_weekend_only && fecha.getDay() !== 0 && fecha.getDay() !== 6)
      && subtotal >= Number(c.min_amount ?? 0)
      && (c.max_uses_total === null || c.current_uses + (totalUsos.get(c.id) ?? 0) < c.max_uses_total)
      && usados(c) < c.max_uses_per_user - (quien === demo && c.max_uses_per_user > 1 ? 1 : 0) // al de demostración le queda alguno por usar
      && (c.trigger_type !== 'first_purchase' || h.primero || (quien === demo && demo.pedidos[0] === h)));
    const cupon = validos.find((c) => c.trigger_type === 'first_purchase') ?? (validos.length > 0 ? A.uno(validos) : null);
    if (!cupon || !A.si(cupon.trigger_type === 'first_purchase' ? 0.65 : 0.45)) return null;
    let descuento = cupon.type === 'percentage' ? (subtotal * Number(cupon.value)) / 100 : cupon.type === 'fixed' ? Number(cupon.value) : 0;
    if (cupon.type === 'percentage' && cupon.max_discount) descuento = Math.min(descuento, Number(cupon.max_discount));
    return { cupon, descuento: centavos(Math.min(descuento, subtotal)), envioGratis: cupon.type === 'free_shipping', pagadoPor: cupon.restaurant_id ? 'restaurant' : 'platform' };
  };

  // ---------- Los pedidos terminados: del pedido a que está listo ----------
  const direccionDe = (quien) => (quien === demo ? A.pesado(demo.direcciones, (d) => (d.is_default ? 4 : 1)) : { street: quien.direccion[0], city: 'Guayaquil', postal_code: '', reference: quien.direccion[1] });
  const CANCELA = { restaurant: 0.42, customer: 0.3, system: 0.16, admin: 0.12 };
  // Dos devoluciones de transferencia que todavía esperan al administrador
  const deDia = (t) => new Date(t).getHours() >= 9 && new Date(t).getHours() < 20;
  const porDevolver = new Set(A.mezclar(lista.filter((h) => h.quien && h.quien !== demo && !h.primero && !h.para && h.t > ahora - 4 * DIA && h.t < ahora - 6 * HORA && deDia(h.t) && abre(h.r, h.t, h.t + 70 * MIN))).slice(0, 2));
  const pedidos = [];
  const cadaDemo = demo ? { cancelado: demo.pedidos[5], retiro: demo.pedidos[8] } : {};
  for (const h of lista) {
    if (!h.quien) continue;
    const { r, t, quien, apuro } = h;
    const { items, subtotal } = elegirPlatos(h);
    const devolver = porDevolver.has(h);
    const retiro = !h.para && !devolver && (h === cadaDemo.retiro || (h !== cadaDemo.cancelado && A.si(0.13)));
    let metodo = h.metodo ?? (h === cadaDemo.cancelado ? 'card' : A.pesado(['card', 'cash', 'transfer'], (m) => ({ card: 0.52, cash: 0.33, transfer: 0.15 })[m]));
    if (devolver) metodo = 'transfer';
    if (metodo === 'transfer' && !devolver && (apuro || !deDia(t) || !abre(r, t, t + 70 * MIN))) metodo = 'card';
    const opcion = retiro ? null : A.pesado(['hand', 'door', 'outside'], (x) => ({ hand: 0.6, door: metodo === 'cash' ? 0 : 0.24, outside: 0.16 })[x]);

    // Un programado se pide antes, y le llega al restaurante una hora antes de la hora elegida
    const media = 30 * MIN;
    const elegida = Math.ceil((t + MINUTOS_ANTES * MIN) / media) * media;
    let programado = null;
    let creado = t;
    if (!apuro && !h.primero && !devolver && h !== cadaDemo.cancelado && A.si(0.06)) {
      const antes = elegida - MINUTOS_ANTES * MIN - A.entre(1.5, 52) * HORA;
      if (antes > quien.pedidos[0].t + HORA && // el primero sigue siendo el primero
        !motivoSinProgramar(r, r.horas, elegida, new Date(antes)) && new Date(antes).getHours() >= 8) { programado = elegida; creado = antes; }
    }
    const pagado = metodo === 'cash' ? null : metodo === 'card' ? creado + A.entre(20, 85) * 1000 : creado + A.entre(9, 32) * MIN;
    const enviado = programado ? programado - MINUTOS_ANTES * MIN : pagado ?? creado;
    if (programado && pagado && pagado > enviado) continue;

    const conCupon = h === cadaDemo.cancelado || devolver ? null : cuponPara(h, creado, subtotal, retiro);
    const propina = retiro || !A.si(0.44) ? 0 : A.uno([0.5, 1, 1, 1.5, 2, 2, 3]);
    const cobro = calcularCobro({ subtotal, restaurante: r, retiro, ...(conCupon && { cupon: conCupon }), propina });
    const casa = retiro ? null : direccionDe(quien);
    const o = {
      id: nuevoId(), h, quien, r, items, conCupon, cobro, metodo, retiro, creado, pagado, enviado, programado, historial: [],
      fila: {
        user_id: quien.id, restaurant_id: r.id, restaurant_name: r.name, status: 'delivered', subtotal: cobro.subtotal, delivery_fee: cobro.envio, tax: cobro.iva, discount_amount: cobro.descuento,
        total: cobro.total, tip_amount: cobro.propina, tax_rate: r.tax_rate, commission_rate: r.commission_rate, commission_amount: cobro.comision, courier_fee: cobro.paraRepartidor,
        restaurant_payout: cobro.paraRestaurante, platform_net: cobro.paraPlataforma, payment_method: metodo, coupon_id: conCupon?.cupon.id ?? null, coupon_funded_by: conCupon?.pagadoPor ?? null,
        fulfillment: retiro ? 'pickup' : 'delivery', delivery_option: opcion, delivery_pin: opcion === 'door' ? null : String(A.entero(0, 9999)).padStart(4, '0'),
        street: casa?.street ?? null, city: casa?.city ?? null, postal_code: casa ? casa.postal_code : null, reference: casa?.reference ?? null,
        special_instructions: A.si(0.13) ? A.uno(T.INSTRUCCIONES) : null, delivery_instructions: !retiro && A.si(0.17) ? A.uno(T.EN_LA_ENTREGA) : null,
      },
    };

    // Se cancela antes de que nadie lo cocine, salvo que lo pida un administrador
    const cancelable = !h.primero && !h.para && !apuro && !(quien === demo) && !conCupon;
    const quienCancela = devolver || h === cadaDemo.cancelado ? 'restaurant' : cancelable && A.si(0.085) ? A.pesado(Object.keys(CANCELA), (x) => CANCELA[x]) : null;
    const preparar = Math.max(...items.map((i) => i.producto.preparation_time ?? 15)) + (items.length - 1) * 2 + (EN_HORA_PICO(new Date(enviado).getHours()) ? 5 : 0);
    o.prep = Math.min(50, Math.max(10, Math.ceil(preparar / 5) * 5));
    if (apuro) o.prep = Math.min(o.prep, 20);
    o.aceptado = enviado + A.entre(0.5, apuro ? 2.5 : 6) * MIN;
    o.listoEstimado = Math.max(o.aceptado + o.prep * MIN, programado ? programado - (retiro ? 0 : MINUTOS_DE_REPARTO) * MIN : 0);
    o.entregaEstimada = o.listoEstimado + (retiro ? 0 : MINUTOS_DE_REPARTO) * MIN;
    if (quienCancela) {
      o.cancelado = quienCancela === 'system' ? enviado + (MINUTOS_PARA_ACEPTAR + A.entre(0, 1)) * MIN : quienCancela === 'admin' ? o.aceptado + A.entre(2, 8) * MIN : enviado + A.entre(1, MINUTOS_PARA_ACEPTAR - 2) * MIN;
      o.fila.status = 'cancelled';
      o.fila.cancelled_by = quienCancela;
      o.fila.cancel_reason = { restaurant: A.uno(T.RECHAZOS), customer: 'Cancelado por el cliente', system: `El restaurante no respondió en ${MINUTOS_PARA_ACEPTAR} minutos`, admin: 'El cliente pidió cancelarlo por teléfono' }[quienCancela];
      o.devuelto = metodo === 'cash' ? null : metodo === 'card' ? o.cancelado : devolver ? null : o.cancelado + A.entre(3, 30) * HORA;
    } else {
      const seRetrasa = !apuro && !programado && A.si(EN_HORA_PICO(new Date(enviado).getHours()) ? 0.17 : 0.09);
      const cocina = o.prep * (seRetrasa ? A.entre(1.6, 2.3) : A.entre(0.78, 1.05)) * MIN;
      o.listo = programado ? Math.max(o.aceptado + 9 * MIN, o.listoEstimado - A.entre(-2, 9) * MIN) : o.aceptado + cocina;
    }
    if (conCupon) {
      const llave = `${conCupon.cupon.id}|${quien.id}`;
      usos.set(llave, (usos.get(llave) ?? 0) + 1);
      totalUsos.set(conCupon.cupon.id, (totalUsos.get(conCupon.cupon.id) ?? 0) + 1);
    }
    pedidos.push(o);
  }

  // ---------- El reparto: cada repartidor lleva un pedido, y no toma otro hasta entregarlo ----------
  for (const o of pedidos.filter((x) => x.listo).sort((a, b) => a.listo - b.listo)) {
    if (o.retiro) { o.entregado = Math.max(o.listo + A.entre(2, 18) * MIN, o.programado ? o.programado - 5 * MIN : 0); continue; }
    const { apuro, para } = o.h;
    const activos = repartidores.filter((c) => c.desde < o.listo);
    const libres = activos.filter((c) => c.libreDesde + 2 * MIN < o.listo);
    const c = para ?? (libres.length > 0 ? A.pesado(libres, (x) => x.peso) : activos.sort((a, b) => a.libreDesde - b.libreDesde)[0]);
    o.asignado = Math.max(o.listo + A.entre(1, apuro ? 3 : 7) * MIN, c.libreDesde + A.entre(2, 5) * MIN);
    o.recogido = o.asignado + A.entre(4, apuro ? 7 : 12) * MIN;
    o.entregado = o.recogido + (A.si(0.06) && !apuro ? A.entre(32, 39) : A.entre(11, apuro ? 20 : 30)) * MIN;
    c.libreDesde = o.entregado;
    c.pedidos.push(o);
    o.reparte = c;
    o.fila.delivery_person_id = c.id;
  }
  const hechos = pedidos.filter((o) => o.cancelado || o.entregado < ahora - 2 * MIN);
  const entregados = hechos.filter((o) => o.entregado).sort((a, b) => a.entregado - b.entregado);
  for (const o of entregados) {
    o.minutos = Math.round((o.entregado - o.creado) / MIN);
    // En un retiro, lo que tarde la persona en pasar no es culpa del restaurante
    o.tarde = o.minutos >= 30 && (o.retiro ? o.listo > o.listoEstimado + 8 * MIN : o.entregado > (o.programado ?? o.entregaEstimada) + 15 * MIN);
    o.pronto = !o.programado && o.entregado < o.entregaEstimada - 4 * MIN && o.minutos <= 40;
  }

  // ---------- Reclamos ----------
  const bebidaDe = (o) => o.items.find((i) => ES_BEBIDA.test(i.producto.categoria));
  const comidaDe = (o) => o.items.filter((i) => !ES_BEBIDA.test(i.producto.categoria));
  const conExtra = (o) => o.items.find((i) => i.extras.some((x) => x.price > 0));
  const cuadra = { extra: conExtra, bebida: bebidaDe, varios: (o) => o.items.length > 1 && comidaDe(o).length > 0, unidades: (o) => o.items.find((i) => i.cantidad > 1 && !ES_BEBIDA.test(i.producto.categoria)), plato: (o) => comidaDe(o).length > 0, entrada: (o) => o.fila.delivery_option === 'outside' && comidaDe(o).length > 0, noche: (o) => !o.retiro && new Date(o.entregado).getHours() >= 20 && comidaDe(o).length > 0 };
  const sinParentesis = (nombre) => nombre.replace(/ \(.*/, '');
  const reclamar = (o, modelo) => {
    const item = { extra: conExtra, bebida: bebidaDe, unidades: cuadra.unidades }[modelo.de]?.(o) ?? comidaDe(o)[0] ?? o.items[0];
    const extra = item.extras.find((x) => x.price > 0);
    const estado = modelo.estado ?? 'approved';
    const creado = Math.min(o.entregado + A.entre(0.2, estado === 'open' ? 6 : 26) * HORA, ahora - 20 * MIN);
    const resuelto = estado === 'open' ? null : creado + A.entre(2, 38) * HORA;
    let coupon_id = null;
    if (estado === 'approved') {
      const valor = Math.min(o.cobro.total, Math.max(0.5, centavos(modelo.de === 'extra' ? extra.price : unidad(item) * modelo.parte)));
      coupon_id = nuevoId();
      o.compensa = { valor, code: `GRACIAS${crypto.randomBytes(4).toString('hex').toUpperCase()}` };
      filas.coupons.push({
        id: coupon_id, code: o.compensa.code, name: `Compensación por tu pedido #${numeroDe(o.id)}`, description: 'Por el problema que reportaste. Solo lo puedes usar tú, en un pedido.', type: 'fixed',
        value: valor, user_id: o.quien.id, max_uses_per_user: 1, max_uses_total: 1, current_uses: 0, active: true, is_weekend_only: false, auto_apply: false, valid_until: resuelto + 60 * DIA, created_at: resuelto, updated_at: resuelto,
      });
    }
    o.reclamo = {
      id: nuevoId(), order_id: o.id, user_id: o.quien.id, restaurant_id: o.r.id, type: modelo.type, has_photo: false, status: estado,
      description: modelo.texto.replace('{plato}', sinParentesis(item.producto.name)).replace('{extra}', extra?.name ?? '').replace('{cantidad}', item.cantidad),
      resolution: modelo.respuesta ?? null, coupon_id, resolved_by: resuelto && accesos.admin ? accesos.admin.id : null, resolved_at: resuelto, created_at: creado,
    };
    filas.order_issues.push(o.reclamo);
  };
  const reclamables = A.mezclar(entregados.filter((o) => o.quien !== demo && !o.h.para));
  for (const modelo of T.RECLAMOS) {
    const abierto = modelo.estado === 'open';
    const o = reclamables.find((x) => !x.reclamo && cuadra[modelo.de](x) && (abierto ? x.entregado > ahora - 44 * HORA && x.entregado < ahora - 40 * MIN : x.entregado < ahora - 4 * DIA));
    if (o) reclamar(o, modelo);
  }
  const suyos = entregados.filter((o) => o.quien === demo);
  const conReclamo = suyos.filter((o) => o.items.length > 1 && comidaDe(o).length > 0 && o.entregado < ahora - 5 * DIA && o.entregado > ahora - 50 * DIA).pop()
    ?? suyos.filter((o) => comidaDe(o).length > 0 && o.entregado < ahora - 5 * DIA && o.entregado > ahora - 50 * DIA).pop();
  if (conReclamo) reclamar(conReclamo, conReclamo.items.length > 1 ? T.RECLAMO_DEL_CLIENTE : { ...T.RECLAMOS[4] });

  // ---------- Reseñas ----------
  const dichos = new Set();
  const veces = new Map();
  const previosDe = (o) => entregados.filter((x) => x.quien === o.quien && x.r === o.r && x.entregado < o.entregado).length;
  const decir = (o, frases) => {
    const contexto = { hora: new Date(o.creado).getHours(), dia: new Date(o.creado).getDay(), previos: previosDe(o), extras: o.items.flatMap((i) => i.extras.map((x) => x.name)) };
    const posibles = frases.filter((f) => (veces.get(f) ?? 0) < 3 && T.esVerdad(f, contexto) && !(f.includes('{min}') && o.programado) && !(/almuerzo/.test(f) && contexto.hora >= 15));
    if (posibles.length === 0) return null;
    const frase = A.pesado(posibles, (f) => 1 / (1 + 3 * (veces.get(f) ?? 0)));
    return { frase, texto: frase.replace('{min}', o.minutos) };
  };
  const comentario = (o, nota) => {
    for (let intento = 0; intento < 25; intento++) {
      const partes = [];
      const plato = A.uno(comidaDe(o).length > 0 ? comidaDe(o) : o.items).producto.name;
      const deEste = T.DE_PLATOS[plato] ?? { bien: [], mal: [] };
      let habla = null;
      const decirDe = (frases) => { const d = decir(o, frases); if (d) { partes.push(d); habla = plato; } };
      if (o.reclamo) partes.push(decir(o, T.CON_PROBLEMA[o.reclamo.type]));
      else if (o.tarde) partes.push(decir(o, nota <= 2 && o.minutos >= 60 ? T.DEMORA.fuerte : nota <= 2 ? deEste.mal : T.DEMORA.suave));
      else if (nota <= 2) { decirDe(deEste.mal); if (A.si(0.4)) partes.push(decir(o, T.GENERALES[nota])); }
      else if (nota === 3) { if (A.si(0.55)) partes.push(decir(o, T.GENERALES[3])); else decirDe(deEste.mal); }
      else {
        const x = A.r();
        if (x < 0.62) decirDe(deEste.bien); else partes.push(decir(o, T.GENERALES[nota]));
        if (A.si(0.38)) partes.push(decir(o, o.retiro ? T.RETIRO : o.pronto ? T.RAPIDO : T.GENERALES[nota]));
      }
      const buenas = partes.filter(Boolean);
      const texto = [...new Set(buenas.map((p) => p.texto))].join(' ');
      if (!texto || dichos.has(texto)) continue;
      dichos.add(texto);
      buenas.forEach((p) => veces.set(p.frase, (veces.get(p.frase) ?? 0) + 1));
      return { texto, habla };
    }
    return null;
  };
  const responder = (o, nota, dicho) => {
    const grupo = o.tarde && !o.reclamo ? 'demora' : nota >= 4 ? (dicho?.habla && !EN_PLURAL.test(dicho.habla) && A.si(0.4) ? 'felizPlato' : 'feliz') : nota === 3 ? 'regular' : 'mal';
    for (let intento = 0; intento < 30; intento++) {
      const frase = A.uno(T.RESPUESTAS[grupo]);
      if (!T.esVerdad(frase, { hora: 12, dia: 1, previos: previosDe(o), extras: [] })) continue;
      const texto = frase.replace('{nombre}', o.quien.nombre.split(' ')[0]).replace('{plato}', sinParentesis(dicho?.habla ?? ''));
      if (!dichos.has(texto)) { dichos.add(texto); return texto; }
    }
    return null;
  };
  // El último pedido del cliente de demostración queda sin calificar, para poder probarlo
  const sinCalificar = suyos[suyos.length - 1];
  const calificados = entregados.filter((o) => o !== sinCalificar && o.entregado < ahora - 50 * MIN && A.si(o.quien === demo ? 0.75 : o.reclamo ? 0.6 : 0.37));
  if (conReclamo && !calificados.includes(conReclamo)) calificados.push(conReclamo);
  for (const r of restaurantes) {
    // Las peores notas van a los pedidos que peor salieron
    const deEste = calificados.filter((o) => o.r === r).map((o) => [(o.reclamo ? 4 : 0) + (o.tarde ? 2.2 + (o.minutos > 80 ? 1 : 0) : 0) + A.r() * 1.8, o]).sort((a, b) => b[0] - a[0]);
    repartirNotas(deEste.length, caracter(r).notas).forEach((nota, i) => { const o = deEste[i][1]; o.nota = o.reclamo || o.tarde ? Math.min(nota, 4) : nota; });
  }
  repartidores.forEach((c, n) => {
    const deEste = calificados.filter((o) => o.reparte === c && A.si(0.9)).map((o) => [(o.entregado - o.recogido) / MIN / 12 + A.r() * 1.5, o]).sort((a, b) => b[0] - a[0]);
    repartirNotas(deEste.length, NOTAS_REPARTO[c === suyo ? 0 : 1 + (n % 8)]).forEach((nota, i) => { deEste[i][1].notaReparto = nota; });
  });
  // De la más nueva a la más antigua: las frases no se repiten mucho, y las primeras que se leen son las recientes
  for (const o of calificados.sort((a, b) => b.entregado - a.entregado)) {
    const creada = Math.min(o.entregado + (A.si(0.6) ? A.entre(0.3, 5) : A.entre(5, 40)) * HORA, ahora - A.entre(3, 40) * MIN);
    const dicho = A.si(o.nota <= 3 ? 0.9 : 0.62) ? comentario(o, o.nota) : null;
    const respuesta = A.si(dicho ? [0.95, 0.9, 0.8, 0.6, 0.5][o.nota - 1] : 0.22) ? responder(o, o.nota, dicho) : null;
    const contestada = creada + A.entre(0.7, 40) * HORA;
    const valeRespuesta = respuesta && contestada < ahora - 10 * MIN;
    o.resena = {
      id: nuevoId(), order_id: o.id, user_id: o.quien.id, restaurant_id: o.r.id, delivery_person_id: o.reparte?.id ?? null, restaurant_rating: o.nota, courier_rating: o.notaReparto ?? null,
      comment: dicho?.texto ?? null, reply: valeRespuesta ? respuesta : null, replied_at: valeRespuesta ? contestada : null, created_at: creada,
    };
    filas.reviews.push(o.resena);
    if (A.si(0.7)) {
      for (const i of o.items) {
        const suya = i.producto.name === dicho?.habla ? o.nota : Math.min(5, Math.max(1, o.nota + A.uno([-1, 0, 0, 0, 1])));
        filas.review_products.push({ review_id: o.resena.id, product_id: i.producto.id, product_name: i.producto.name, rating: o.nota <= 2 ? Math.min(suya, 3) : suya });
      }
    }
  }

  // ---------- Propinas después de la entrega ----------
  const sinPropina = entregados.filter((o) => o.reparte && o.cobro.propina === 0 && o !== sinCalificar);
  const ultimasSuyas = sinPropina.filter((o) => o.reparte === suyo).slice(-9);
  for (const o of sinPropina) {
    if (!A.si(0.07) && !(ultimasSuyas.includes(o) && A.si(0.7))) continue;
    o.propinaDespues = { valor: A.uno([0.5, 1, 1, 1.5, 2]), cuando: Math.min(o.entregado + A.entre(0.1, 20) * HORA, ahora - 5 * MIN) };
  }

  // ---------- Efectivo que los repartidores entregan a la plataforma, los lunes ----------
  for (const c of repartidores) {
    const cobrados = c.pedidos.filter((o) => o.metodo === 'cash' && hechos.includes(o)).sort((a, b) => a.entregado - b.entregado);
    const debe = c === suyo ? cobrados.slice(0, -2) : cobrados; // al de demostración siempre le queda algo por entregar
    for (let lunes = inicio + ((8 - new Date(inicio).getDay()) % 7) * DIA; lunes < ahora; lunes += 7 * DIA) {
      const recibido = lunes + A.entre(9, 12) * HORA;
      const suyos2 = debe.filter((o) => !o.recibo && o.entregado < lunes);
      if (recibido > ahora || suyos2.length === 0) continue;
      const amount = centavos(suyos2.reduce((s, o) => s + o.cobro.total - o.cobro.paraRepartidor - o.cobro.propina, 0));
      const recibo = { id: nuevoId(), courier_id: c.id, amount, orders_count: suyos2.length, received_by: accesos.admin?.id ?? crypto.randomUUID().slice(0, 24) + MARCA, created_at: recibido };
      suyos2.forEach((o) => { o.recibo = recibo.id; });
      filas.courier_cash_receipts.push(recibo);
    }
  }

  // ---------- Lo que está pasando ahora ----------
  // Los que un repartidor puede tomar van a la puerta y pagados con tarjeta: así no piden un PIN que nadie podría darle.
  const enCurso = [];
  const conPedido = new Set();
  const nuevoEnCurso = (r, creado, estado, extra = {}) => {
    const libresAhora = clientes.filter((c) => c.id && c.peso > 0 && !conPedido.has(c) && (c.ultimo ?? 0) + 3 * HORA < creado);
    if (libresAhora.length === 0) return null;
    const quien = A.uno(libresAhora);
    conPedido.add(quien);
    const { items, subtotal } = elegirPlatos({ r, quien });
    const propina = extra.metodo === 'transfer' ? 0 : A.uno([0, 1, 1, 1.5, 2]);
    const cobro = calcularCobro({ subtotal, restaurante: r, propina });
    const metodo = extra.metodo ?? 'card';
    const pagado = metodo === 'card' ? creado + 40 * 1000 : null;
    const o = {
      id: nuevoId(), quien, r, items, cobro, metodo, retiro: false, creado, pagado, enviado: extra.programado ? null : pagado, programado: extra.programado ?? null,
      fila: {
        user_id: quien.id, restaurant_id: r.id, restaurant_name: r.name, status: estado, subtotal: cobro.subtotal, delivery_fee: cobro.envio, tax: cobro.iva, discount_amount: 0, total: cobro.total, tip_amount: cobro.propina,
        tax_rate: r.tax_rate, commission_rate: r.commission_rate, commission_amount: cobro.comision, courier_fee: cobro.paraRepartidor, restaurant_payout: cobro.paraRestaurante, platform_net: cobro.paraPlataforma,
        payment_method: metodo, coupon_id: null, coupon_funded_by: null, fulfillment: 'delivery', delivery_option: 'door', delivery_pin: null, street: quien.direccion[0], city: 'Guayaquil', postal_code: '', reference: quien.direccion[1],
        special_instructions: A.si(0.3) ? A.uno(T.INSTRUCCIONES) : null, delivery_instructions: null,
      },
    };
    enCurso.push(o);
    hechos.push(o);
    return o;
  };
  const abiertos = restaurantes.filter((r) => abre(r, ahora - 70 * MIN, ahora));
  const turno = (i) => abiertos[i % abiertos.length];
  const cocinar = (o, aceptado, prep) => { o.aceptado = aceptado; o.prep = prep; o.listoEstimado = aceptado + prep * MIN; o.entregaEstimada = o.listoEstimado + MINUTOS_DE_REPARTO * MIN; };
  if (abiertos.length > 0) {
    for (let i = 0; i < 3; i++) { // en camino, cada uno con un repartidor ficticio que estaba libre
      const recogido = ahora - A.entre(3, 11) * MIN;
      const asignado = recogido - A.entre(4, 9) * MIN;
      const c = A.mezclar(repartidores).find((x) => x !== suyo && !x.enCamino && x.libreDesde + 2 * MIN < asignado);
      const listo = asignado - A.entre(1, 5) * MIN;
      const aceptado = listo - A.entre(15, 22) * MIN;
      const o = c && nuevoEnCurso(turno(i), aceptado - A.entre(1.5, 4) * MIN, 'delivering');
      if (!o) continue;
      cocinar(o, aceptado, 20);
      Object.assign(o, { listo, asignado, recogido, reparte: c });
      o.fila.delivery_person_id = c.id;
      c.enCamino = true;
    }
    for (let i = 0; i < 4; i++) { // listos, esperando repartidor
      const listo = ahora - A.entre(1, 8) * MIN;
      const aceptado = listo - A.entre(14, 21) * MIN;
      const o = nuevoEnCurso(turno(i), aceptado - A.entre(1.5, 4) * MIN, 'ready');
      if (o) { cocinar(o, aceptado, 20); o.listo = listo; }
    }
    for (let i = 0; i < 4; i++) { // en la cocina
      const aceptado = ahora - A.entre(2, 13) * MIN;
      const o = nuevoEnCurso(turno(i + 1), aceptado - A.entre(1.5, 4) * MIN, 'preparing');
      if (o) cocinar(o, aceptado, A.uno([20, 25, 30]));
    }
    nuevoEnCurso(turno(0), ahora - A.entre(15, 40) * MIN, 'pending', { metodo: 'transfer' }); // todavía no sube el comprobante
  }
  for (const r of restaurantes) { // programados: también los de un restaurante que ahora está cerrado
    for (let i = 0; i < 2; i++) {
      const creado = ahora - A.entre(1, 16) * HORA;
      for (let intento = 0; intento < 80; intento++) {
        const media = 30 * MIN;
        const programado = Math.round((inicioDelDia(ahora) + A.entero(2, 5) * DIA + A.pesado(POR_HORA.map((_, h) => h), (h) => POR_HORA[h]) * HORA + A.uno([0, 30]) * MIN) / media) * media;
        if (programado > ahora + 2 * DIA && !motivoSinProgramar(r, r.horas, programado, new Date(creado))) { nuevoEnCurso(r, creado, 'scheduled', { programado }); break; }
      }
    }
  }

  // ---------- De los pedidos a las filas ----------
  const avisar = (user_id, creada, tipo, titulo, texto, o, url, leida) => filas.notifications.push({ id: nuevoId(), user_id, type: tipo, title: titulo, message: `Pedido #${numeroDe(o.id)}: ${texto}`, is_read: leida, related_order_id: o.id, action_url: url, created_at: creada });
  for (const o of hechos) {
    const f = o.fila;
    const cocina = accesos.locales[o.r.id]?.id ?? null;
    const admin = accesos.admin?.id ?? null;
    const paso = (status, cuando, por = null, notas = null) => cuando && filas.order_status_history.push({ id: nuevoId(), order_id: o.id, status, changed_by: por, change_type: por ? 'manual' : 'automatic', notes: notas ?? NOTA_AUTOMATICA, created_at: cuando });
    const confirma = o.metodo === 'transfer' && o.pagado ? [admin, 'Transferencia confirmada con el comprobante'] : [];
    if (o.programado) { if (o.pagado) paso('scheduled', o.pagado, ...confirma); paso('placed', o.enviado, null, 'Enviado al restaurante una hora antes'); } else if (o.pagado) paso('placed', o.pagado, ...confirma);
    if (!o.cancelado || o.cancelado > (o.aceptado ?? Infinity)) paso('preparing', o.aceptado, cocina);
    if (!o.cancelado) {
      paso('ready', o.listo, cocina);
      paso('delivering', o.recogido, o.reparte?.id);
      paso('delivered', o.entregado, o.retiro ? cocina : o.reparte?.id);
    } else paso('cancelled', o.cancelado, { customer: o.quien.id, restaurant: cocina, admin }[f.cancelled_by] ?? null, f.cancel_reason);
    const cocinado = !o.cancelado || o.cancelado > o.aceptado;
    const devolucion = o.metodo === 'transfer' && !o.devuelto ? 'refund_pending' : 'refunded';
    const pago = o.cancelado ? (o.metodo === 'cash' ? 'pending' : devolucion) : (o.metodo === 'cash' ? (o.entregado ? 'completed' : 'pending') : o.pagado ? 'completed' : 'pending');
    const orden = {
      id: o.id, ...f, created_at: o.creado, updated_at: o.devuelto ?? o.cancelado ?? o.entregado ?? o.recogido ?? o.listo ?? o.aceptado ?? o.pagado ?? o.creado, scheduled_for: o.programado, placed_at: o.enviado,
      preparing_at: cocinado ? o.aceptado : null, ready_at: o.listo, accepted_at: o.asignado, picked_up_at: o.recogido, delivering_at: o.recogido, delivered_at: o.entregado,
      prep_minutes: cocinado && o.aceptado ? o.prep : null, estimated_ready_at: cocinado ? o.listoEstimado : null, estimated_delivery: cocinado ? o.entregaEstimada : null,
      payment_status: pago, payment_confirmed_at: o.metodo === 'cash' ? o.entregado : o.pagado, discount: 0, pin_attempts: 0, tip_after_amount: o.propinaDespues?.valor ?? 0, cash_receipt_id: o.recibo ?? null, settlement_id: null,
      cancelled_by: f.cancelled_by ?? null, cancel_reason: f.cancel_reason ?? null, delivery_person_id: f.delivery_person_id ?? null,
    };
    filas.orders.push(orden);
    for (const i of o.items) {
      const item = nuevoId();
      filas.order_items.push({ id: item, order_id: o.id, product_id: i.producto.id, product_name: i.producto.name, quantity: i.cantidad, unit_price: i.producto.price, subtotal: valorDe(i), preparation_minutes: i.producto.preparation_time, created_at: o.creado });
      for (const x of i.extras) filas.order_item_extras.push({ id: nuevoId(), order_item_id: item, extra_id: x.id, name: x.name, price: x.price, created_at: o.creado });
    }
    if (o.conCupon) filas.coupon_usage.push({ id: nuevoId(), coupon_id: o.conCupon.cupon.id, user_id: o.quien.id, order_id: o.id, discount_amount: o.conCupon.envioGratis ? o.cobro.paraRepartidor : o.cobro.descuento, used_at: o.creado });

    // Los cobros, como los guarda ms4-pagos
    const cobrar = (datos) => filas.payments.push({ id: nuevoId(), order_id: o.id, user_id: o.quien.id, restaurant_id: o.r.id, amount: o.cobro.total, payment_method: o.metodo, payment_data: {}, error_message: null, kind: 'order', ...datos });
    if (o.metodo === 'card' && o.pagado && !o.programado && o.pagado - o.creado > 70 * 1000) cobrar({ status: 'failed', transaction_id: null, error_message: 'La tarjeta fue rechazada. Prueba con otra', created_at: o.creado + 25 * 1000, updated_at: o.creado + 25 * 1000 });
    if (o.metodo === 'card') cobrar({ status: o.cancelado ? 'refunded' : 'completed', transaction_id: `TXN-${crypto.randomUUID()}`, created_at: o.pagado, updated_at: o.cancelado ?? o.pagado });
    if (o.metodo === 'cash') cobrar({ status: o.entregado ? 'completed' : 'pending', transaction_id: `CASH-${crypto.randomUUID()}`, created_at: o.creado + 1000, updated_at: o.entregado ?? o.creado + 1000 });
    if (o.metodo === 'transfer' && o.pagado) cobrar({ status: o.cancelado ? devolucion : 'completed', transaction_id: `TRANSFER-${o.id}`, payment_data: { confirmado_por: admin }, created_at: o.pagado, updated_at: o.devuelto ?? o.cancelado ?? o.pagado });
    if (o.propinaDespues) cobrar({ status: 'completed', kind: 'tip', payment_method: 'card', amount: o.propinaDespues.valor, transaction_id: `TIP-${crypto.randomUUID()}`, created_at: o.propinaDespues.cuando, updated_at: o.propinaDespues.cuando });

    // Notificaciones, solo de las cuentas con las que se puede entrar
    const momento = (evento, cuando, estado, previo) => {
      const [tipo, titulo, texto] = MENSAJES[evento];
      const visto = { ...orden, status: estado ?? evento, scheduled_for: o.programado, payment_status: evento === 'cancelled' ? (o.metodo === 'transfer' ? 'refund_pending' : pago) : pago };
      avisar(o.quien.id, cuando, tipo, titulo, texto(visto, previo), o, `/orders/${o.id}`, cuando < ahora - 40 * HORA || (cuando < ahora - 5 * HORA && !['delivered', 'cancelled'].includes(evento)));
    };
    if (o.quien === demo) {
      momento('created', o.creado, o.metodo !== 'cash' ? 'pending' : o.programado ? 'scheduled' : 'placed');
      if (o.programado) { if (o.pagado) momento('scheduled', o.pagado); momento('placed', o.enviado, 'placed', 'scheduled'); } else if (o.pagado) momento('placed', o.pagado, 'placed', 'pending');
      if (cocinado) momento('preparing', o.aceptado);
      if (o.listo) momento('ready', o.listo);
      if (o.recogido) momento('delivering', o.recogido);
      if (o.entregado) momento('delivered', o.entregado);
      if (o.cancelado) momento('cancelled', o.cancelado);
      if (o.resena?.reply) avisar(demo.id, o.resena.replied_at, 'review_reply', '💬 Respondieron tu reseña', 'el restaurante respondió tu reseña', o, `/orders/${o.id}`, o.resena.replied_at < ahora - 4 * DIA);
      if (o.reclamo?.resolved_at) avisar(demo.id, o.reclamo.resolved_at, 'issue_resolved', '🎁 Reclamo aprobado', `te dimos un cupón de $${o.compensa.valor.toFixed(2)}: ${o.compensa.code}`, o, `/orders/${o.id}`, true);
    }
    if (o.propinaDespues && o.reparte === suyo) avisar(suyo.id, o.propinaDespues.cuando, 'tip', '💛 Propina', `te dejaron $${o.propinaDespues.valor.toFixed(2)}`, o, '/delivery/earnings', o.propinaDespues.cuando < ahora - 2 * DIA);
    if (cocina && o.enviado && o.enviado > ahora - 12 * DIA) {
      const url = `/restaurant/orders?pedido=${o.id}`;
      avisar(cocina, o.enviado, PARA_EL_RESTAURANTE.placed[0], PARA_EL_RESTAURANTE.placed[1], PARA_EL_RESTAURANTE.placed[2](orden), o, url, true);
      if (o.cancelado && f.cancelled_by !== 'restaurant') avisar(cocina, o.cancelado, PARA_EL_RESTAURANTE.cancelled[0], PARA_EL_RESTAURANTE.cancelled[1], PARA_EL_RESTAURANTE.cancelled[2](orden), o, url, true);
    }
    if (admin && o.metodo === 'transfer' && o.pagado && o.pagado > ahora - 45 * DIA) avisar(admin, o.pagado - 4 * MIN, 'receipt_uploaded', ...PARA_EL_ADMINISTRADOR.comprobante(orden), o, `/orders/${o.id}`, true);
    if (admin && o.reclamo) avisar(admin, o.reclamo.created_at, 'issue_opened', ...PARA_EL_ADMINISTRADOR.reclamo(), o, '/admin/issues', o.reclamo.status !== 'open');
  }
  // A cada cuenta le quedan algunas sin leer: las dos últimas del restaurante, y la última propina del repartidor
  const ultimas = (id, cuantas) => filas.notifications.filter((n) => n.user_id === id).sort((a, b) => b.created_at - a.created_at).slice(0, cuantas).forEach((n) => { n.is_read = false; });
  Object.values(accesos.locales).forEach((c) => ultimas(c.id, 2));
  if (suyo) ultimas(suyo.id, 1);
  if (demo) ultimas(demo.id, 2);

  // ---------- Favoritos, tarjetas y último acceso ----------
  const favorito = (user_id, p, cuando) => filas.favorites.push({ id: nuevoId(), user_id, product_id: p.id, created_at: cuando });
  for (const c of clientes.filter((x) => x.id && x.tipo !== 'unavez')) for (const p of [...c.platos.values()].slice(0, A.entero(0, 3))) favorito(c.id, p, c.pedidos[0].t + HORA);
  if (demo) {
    restaurantes.forEach((r, i) => A.mezclar(r.productos.filter((p) => !ES_BEBIDA.test(p.categoria))).slice(0, i === 0 ? 2 : 1).forEach((p) => favorito(demo.id, p, inicio + (6 + i * 13) * DIA)));
    const anio = new Date(ahora).getFullYear();
    [['visa', '4242', 8, anio + 2, true], ['mastercard', '5454', 3, anio + 3, false]].forEach(([card_type, last_four_digits, expiry_month, expiry_year, is_default], i) => filas.saved_cards.push({
      id: nuevoId(), user_id: demo.id, card_type, last_four_digits, cardholder_name: P.sinTildes(demo.nombre).toUpperCase(), expiry_month, expiry_year, is_default, created_at: inicio + (4 + i * 30) * DIA,
    }));
  }
  for (const u of filas.users) {
    const suyas = filas.orders.filter((o) => o.user_id === u.id || o.delivery_person_id === u.id).map((o) => o.accepted_at ?? o.created_at);
    u.last_login = u.role === 'customer' ? Math.max(u.created_at, ...filas.orders.filter((o) => o.user_id === u.id).map((o) => o.created_at)) : Math.max(u.created_at, ...suyas);
  }
  return filas;
};

module.exports = { generar, instante, inicioDelDia, semanaDe, nuevoId, MARCA, MARCA_ACCESO, SEMANAS, DIA, HORA, MIN };
