// Copia los datos de la base antigua (todo junto) a las cuatro bases nuevas.
// Uso:  node base-de-datos/migrar.js              copia y verifica
//       node base-de-datos/migrar.js --rehacer    vacía las bases nuevas y copia otra vez
//       node base-de-datos/migrar.js --verificar  solo compara, no cambia nada
// La base antigua se abre en modo de solo lectura: no se modifica nunca.
// Se busca en ORIGEN_DATABASE_URL o, si no está, en los .env que todavía apunten a ella.
const crypto = require('crypto');
const C = require('./comun');

const NOMBRE_RESTAURANTE = 'Restaurante principal';
const MAPA = Object.fromEntries(C.PARTES.flatMap((parte) => C.REPARTO[parte].tablas
  .filter((t) => !C.TABLAS_NUEVAS.includes(t)).map((t) => [t, parte])));
const NO_SE_COPIAN = { orders: ['payment_token'] }; // sin uso y vacía
const SUMAS = {
  orders: ['subtotal', 'delivery_fee', 'tax', 'discount_amount', 'total'],
  order_items: ['subtotal'], order_item_extras: ['price'], payments: ['amount'],
  products: ['price'], product_extras: ['price'], coupon_usage: ['discount_amount'], coupons: ['current_uses'],
};

const urlOrigen = () => {
  if (process.env.ORIGEN_DATABASE_URL) return process.env.ORIGEN_DATABASE_URL;
  const candidatas = C.PARTES.map((p) => C.leerVariable(C.rutaEnv(C.REPARTO[p].servicio), 'DATABASE_URL')).filter(Boolean);
  const url = candidatas.find((u) => !new URL(u).pathname.startsWith(`/${C.PREFIJO}`));
  if (!url) throw new Error('No se encuentra la base antigua. Indica su conexión en ORIGEN_DATABASE_URL');
  return url;
};

/** Todas las filas como texto, para no perder precisión en fechas ni importes, y en el orden en que están guardadas. */
async function leer(cliente, tabla) {
  const { rows: columnas } = await cliente.query(
    `SELECT column_name AS c FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`, [tabla]);
  if (columnas.length === 0) return [];
  const { rows } = await cliente.query(`SELECT ${columnas.map(({ c }) => `"${c}"::text`).join(', ')} FROM ${tabla} ORDER BY ctid`);
  return rows;
}

async function leerOrigen(cliente) {
  await cliente.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const datos = {};
  for (const tabla of Object.keys(MAPA)) datos[tabla] = await leer(cliente, tabla);
  await cliente.query('COMMIT');
  return datos;
}

const esHashValido = (hash) => /^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(hash);

/** Pedidos con tarjeta cobrados en payments que en orders se quedaron como pendientes. */
const cobradosSinReflejar = (datos) => {
  const cobros = new Map(datos.payments.filter((p) => p.status === 'completed').map((p) => [p.order_id, p]));
  return new Map(datos.orders.filter((o) => o.payment_method === 'card' && o.payment_status === 'pending' && cobros.has(o.id))
    .map((o) => [o.id, cobros.get(o.id)]));
};

/** Añade lo que el modelo nuevo necesita. No cambia los objetos leídos. */
function transformar(datos, restaurante) {
  const conRestaurante = (fila) => ({ ...fila, restaurant_id: restaurante.id });
  const recuperaron = new Set(datos.password_reset_tokens.filter((t) => t.is_used === 'true').map((t) => t.user_id));
  const tieneContrasena = (u) => {
    if (!esHashValido(u.password_hash)) return 'false';
    return !u.google_id || recuperaron.has(u.id) ? 'true' : null;
  };
  const minutos = new Map(datos.products.map((p) => [p.id, p.preparation_time]));
  const duenos = new Map(datos.orders.map((o) => [o.id, o.user_id]));
  const cobrados = cobradosSinReflejar(datos);
  return {
    ...datos,
    restaurants: [restaurante],
    users: datos.users.map((u) => ({ ...u, has_password: tieneContrasena(u) })),
    categories: datos.categories.map(conRestaurante),
    products: datos.products.map(conRestaurante),
    coupons: datos.coupons.map(conRestaurante),
    orders: datos.orders.map(({ payment_token, ...o }) => ({
      ...conRestaurante(o),
      ...(cobrados.has(o.id) && { payment_status: 'completed', payment_confirmed_at: cobrados.get(o.id).created_at }),
    })),
    order_items: datos.order_items.map((i) => ({ ...i, preparation_minutes: minutos.get(i.product_id) ?? null })),
    payments: datos.payments.map((p) => ({ ...conRestaurante(p), user_id: duenos.get(p.order_id) ?? null })),
  };
}

async function insertar(cliente, tabla, filas) {
  if (filas.length === 0) return;
  const columnas = Object.keys(filas[0]);
  for (let i = 0; i < filas.length; i += 500) {
    const grupo = filas.slice(i, i + 500);
    const valores = grupo.map((_, f) => `(${columnas.map((__, c) => `$${f * columnas.length + c + 1}`).join(', ')})`);
    await cliente.query(`INSERT INTO ${tabla} (${columnas.map((c) => `"${c}"`).join(', ')}) VALUES ${valores.join(', ')}`,
      grupo.flatMap((fila) => columnas.map((c) => fila[c])));
  }
}

const sumar = (filas, columna) => {
  const total = filas.reduce((s, f) => s + BigInt((f[columna] ?? '0').replace(/^(-?\d+)$/, '$1.00').replace('.', '')), 0n);
  return (Number(total) / 100).toFixed(2);
};
const porId = (filas) => [...filas].sort((a, b) => (a.id < b.id ? -1 : 1));
const huella = (filas, columnas) => crypto.createHash('sha256')
  .update(JSON.stringify(porId(filas).map((f) => columnas.map((c) => f[c])))).digest('hex').slice(0, 12);

/** Compara tabla por tabla: filas, sumas y contenido. Devuelve los problemas y las correcciones previstas. */
async function comparar(datos, destinos, mostrar = true) {
  const problemas = [];
  const correcciones = [];
  const cobrados = cobradosSinReflejar(datos);
  const tabla = [];
  for (const [nombre, parte] of Object.entries(MAPA)) {
    const antes = datos[nombre];
    const despues = await leer(destinos[parte], nombre);
    const columnas = antes.length ? Object.keys(antes[0]).filter((c) => !NO_SE_COPIAN[nombre]?.includes(c)) : [];
    if (antes.length !== despues.length) problemas.push(`${nombre}: había ${antes.length} filas y hay ${despues.length}`);
    for (const c of SUMAS[nombre] || []) {
      const [a, d] = [sumar(antes, c), sumar(despues, c)];
      if (a !== d) problemas.push(`${nombre}.${c}: sumaba ${a} y suma ${d}`);
    }
    const nuevas = new Map(despues.map((f) => [f.id, f]));
    for (const fila of antes) {
      for (const c of columnas) {
        const nueva = nuevas.get(fila.id);
        if (nueva && nueva[c] !== fila[c]) {
          const prevista = nombre === 'orders' && cobrados.has(fila.id) && ['payment_status', 'payment_confirmed_at'].includes(c);
          (prevista ? correcciones : problemas).push(`${nombre} ${fila.id}: ${c} era ${fila[c]} y es ${nueva[c]}`);
        }
      }
    }
    tabla.push({ base: C.nombreBase(parte), tabla: nombre, antes: antes.length, después: despues.length,
      sumas: (SUMAS[nombre] || []).map((c) => `${c} ${sumar(despues, c)}`).join(', '),
      contenido: huella(antes, columnas) === huella(despues, columnas) ? 'igual' : 'con cambios' });
  }
  if (mostrar) {
    console.table(tabla);
    console.log(`Huella de la base antigua: ${huella(Object.keys(MAPA).map((t) => ({ id: t, h: huella(datos[t], Object.keys(datos[t][0] || {})) })), ['id', 'h'])}`);
    if (correcciones.length) console.log(`Correcciones previstas (cobros con tarjeta que orders no reflejaba), ${cobrados.size} pedidos:\n  ${correcciones.join('\n  ')}`);
    console.log(problemas.length ? `HAY ${problemas.length} DIFERENCIAS SIN EXPLICAR:\n  ${problemas.join('\n  ')}` : 'Todo coincide.');
  }
  return { problemas, correcciones };
}

/** Vaciar solo es seguro si en las bases nuevas no hay nada que no venga de la antigua. */
async function comprobarQueSePuedeVaciar(datos, destinos) {
  for (const parte of C.PARTES) {
    const url = C.leerVariable(C.rutaEnv(C.REPARTO[parte].servicio), 'DATABASE_URL');
    // Una copia de ensayo va a otras bases, indicadas por entorno: esas no las usa ningún servicio
    if (url && new URL(url).pathname === new URL(C.urlDeParte(parte)).pathname) {
      throw new Error(`${C.REPARTO[parte].servicio} ya usa la base nueva: rehacer la copia borraría lo hecho desde entonces`);
    }
    for (const tabla of C.REPARTO[parte].tablas.filter((t) => !['restaurants', 'restaurant_hours'].includes(t))) {
      const conocidas = new Set((datos[tabla] || []).map((f) => f.id));
      const propias = (await leer(destinos[parte], tabla)).filter((f) => !conocidas.has(f.id));
      if (propias.length) throw new Error(`${C.nombreBase(parte)}.${tabla} tiene ${propias.length} filas que no están en la base antigua. No se borra nada`);
    }
  }
}

async function principal({ rehacer, soloVerificar }) {
  const origen = await C.conectar(urlOrigen(), { soloLectura: true });
  const destinos = {};
  try {
    const datos = await leerOrigen(origen);
    for (const parte of C.PARTES) destinos[parte] = await C.conectar(C.urlDeParte(parte), { soloLectura: soloVerificar });
    if (soloVerificar) return (await comparar(datos, destinos)).problemas.length === 0;

    const restaurantes = await leer(destinos.menu, 'restaurants');
    const llenas = [];
    for (const [tabla, parte] of Object.entries(MAPA)) if ((await leer(destinos[parte], tabla)).length) llenas.push(tabla);
    if (llenas.length && !rehacer) throw new Error(`Las bases nuevas ya tienen datos (${llenas.join(', ')}). Para copiar otra vez: --rehacer`);
    if (restaurantes.length > 1) throw new Error('Ya hay varios restaurantes en la base nueva. No se borra nada');
    if (rehacer) await comprobarQueSePuedeVaciar(datos, destinos);

    const { rows: [{ ahora }] } = await destinos.menu.query('SELECT LOCALTIMESTAMP::text AS ahora');
    const restaurante = restaurantes[0] || { id: crypto.randomUUID(), name: NOMBRE_RESTAURANTE, created_at: ahora, updated_at: ahora };
    const nuevos = transformar(datos, restaurante);

    // Las cuatro copias se confirman al final, y solo si todas coinciden con el origen
    for (const parte of C.PARTES) {
      const { tablas } = C.REPARTO[parte];
      await destinos[parte].query('BEGIN');
      if (rehacer) await destinos[parte].query(`TRUNCATE ${tablas.join(', ')}`);
      for (const tabla of tablas.filter((t) => nuevos[t])) await insertar(destinos[parte], tabla, nuevos[tabla]);
    }
    const { problemas } = await comparar(datos, destinos);
    for (const parte of C.PARTES) await destinos[parte].query(problemas.length ? 'ROLLBACK' : 'COMMIT');
    console.log(problemas.length ? 'No se ha guardado nada.' : 'Copia guardada en las cuatro bases.');
    return problemas.length === 0;
  } finally {
    // Cerrar una conexión con una transacción abierta la deshace
    await Promise.all([origen, ...Object.values(destinos)].map((c) => c.end()));
  }
}

principal({ rehacer: process.argv.includes('--rehacer'), soloVerificar: process.argv.includes('--verificar') })
  .then((bien) => process.exit(bien ? 0 : 1))
  .catch((error) => { console.error('Error:', error.message); process.exit(1); });
