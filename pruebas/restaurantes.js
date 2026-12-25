// La plataforma con varios restaurantes: los escenarios de la sesion 5.
// Cada prueba devuelve [funciona, detalle]. Ninguna depende de la hora en que corra.
const path = require('path');
const T = require('./entorno');
const { pedir, crearUsuario, crearProducto, crearRestaurante, crearLocal, ponerHorario, turnoRelativo, CLAVE } = T;

const comprobar = (condicion, mensaje) => { if (!condicion) throw new Error(mensaje); };
const ok = (r, estado = 200) => { comprobar(r.estado === estado, `se esperaba HTTP ${estado} y llego ${r.estado}: ${r.texto.slice(0, 250)}`); return r.datos; };
const como = (u) => (metodo, ruta, cuerpo) => pedir(metodo, ruta, { token: u?.token, ...(cuerpo !== undefined && { cuerpo }) });

const restaurantes = [
  ['R1', 'Horarios: abierto, cerrado, madrugada, 24 horas y programar desde una hora despues de abrir', async () => {
    const H = require(path.join(T.RAIZ, 'backend/ms2-menu/src/servicios/horarios'));
    const activo = { status: 'active', paused_until: null }; const turno = (d, a, c) => ({ day_of_week: d, opens: a, closes: c });
    const todos = (a, c) => [0, 1, 2, 3, 4, 5, 6].map((d) => turno(d, a, c)); const en = (t) => new Date(`2026-03-${t}:00-05:00`); // 2026-03-02 es lunes
    const abierto = (horas, t) => H.estadoActual(activo, horas, en(t)).is_open;
    const dia = todos('08:00', '15:00');
    comprobar([['02T07:59', false], ['02T08:00', true], ['02T14:59', true], ['02T15:00', false]].every(([t, v]) => abierto(dia, t) === v), 'horario de dia');
    const noche = [turno(1, '18:00', '02:00')];
    comprobar([['02T17:59', false], ['02T23:30', true], ['03T01:59', true], ['03T02:00', false], ['02T01:00', false]].every(([t, v]) => abierto(noche, t) === v), 'horario de madrugada');
    comprobar(['02T00:00', '04T03:33', '08T23:59'].every((t) => abierto(T.TODO_EL_DIA, t)) && H.estadoActual(activo, T.TODO_EL_DIA, en('02T00:00')).always_open, '24 horas');
    comprobar(!abierto([], '02T12:00') && H.estadoActual(activo, dia, en('02T16:00')).opens_at.getTime() === en('03T08:00').getTime(), 'proxima apertura');
    // Programar: de una hora despues de abrir al cierre, con una hora de antelacion y hasta 7 dias
    const puede = (horas, cuando, ahora = '02T03:00', r = activo) => H.motivoSinProgramar(r, horas, en(cuando), en(ahora)) === null;
    comprobar(puede(dia, '02T09:00') && puede(dia, '02T15:00') && !puede(dia, '02T08:59') && !puede(dia, '02T15:01'), 'ventana del dia');
    comprobar(!puede(dia, '02T10:59', '02T10:00') && puede(dia, '02T11:00', '02T10:00'), 'una hora de antelacion');
    comprobar(puede(dia, '09T09:00', '02T10:00') && !puede(dia, '09T11:00', '02T10:00') && !puede(dia, '01T10:00', '02T10:00'), 'maximo 7 dias y nunca en el pasado');
    comprobar(puede(T.TODO_EL_DIA, '03T00:10', '02T22:00') && puede(noche, '03T01:30') && !puede(noche, '02T18:30'), '24 horas y madrugada');
    comprobar(!puede(dia, '02T11:00', '02T09:00', { ...activo, paused_until: en('02T12:00') }) && puede(dia, '02T12:30', '02T09:00', { ...activo, paused_until: en('02T12:00') }), 'pausa');
    const horas = H.horasParaProgramar(activo, dia, en('02T10:00')); comprobar(horas.flatMap((d) => d.times).every((t) => H.motivoSinProgramar(activo, dia, t, en('02T10:00')) === null) && horas[0].date === '2026-03-02', 'horas ofrecidas');
    // Agotado por hoy
    const vuelve = (h, t, esperado) => comprobar(H.finDeHoy(h, en(t)).getTime() === en(esperado).getTime(), `agotado a las ${t}: ${H.finDeHoy(h, en(t))}`);
    vuelve(dia, '02T10:00', '03T08:00'); vuelve(T.TODO_EL_DIA, '02T10:00', '03T00:00'); vuelve(dia, '02T06:00', '03T08:00');
    for (const [mal, h] of [['tres turnos', [turno(1, '08:00', '09:00'), turno(1, '10:00', '11:00'), turno(1, '12:00', '13:00')]], ['cruzados', [turno(1, '08:00', '12:00'), turno(1, '11:00', '13:00')]], ['cruzados de noche', [turno(6, '20:00', '03:00'), turno(0, '02:00', '10:00')]], ['hora', [turno(1, '8:00', '25:00')]], ['dia', [turno(7, '08:00', '09:00')]]]) comprobar(H.revisarHorario(h), `acepta ${mal}`);
    comprobar(H.revisarHorario([turno(1, '08:00', '12:00'), turno(1, '12:00', '20:00'), ...T.TODO_EL_DIA.filter((x) => x.day_of_week > 1)]) === null, 'rechaza un horario bueno');
    return [true, 'ok'];
  }],
  ['R2', 'Lista y pagina de restaurantes: buscar por local o plato, filtrar, y ni rastro de los suspendidos', async (e) => {
    const abierto = await crearRestaurante(e, { name: 'Fonda Ñandú', cuisine: 'Criolla', min_order: 5 }); const cerrado = await crearRestaurante(e, { name: 'Cerrado', cuisine: 'Mariscos', hours: turnoRelativo(180, 120) });
    const suspendido = await crearRestaurante(e, { name: 'Suspendido', status: 'suspended' }); const pausado = await crearRestaurante(e, { name: 'Pausado', cuisine: 'Mariscos', paused_until: new Date(Date.now() + 6e5), pause_reason: 'Sin gas' });
    for (const [r, nombre] of [[abierto, 'Sopa de limón'], [suspendido, 'Limón secreto']]) { const p = await crearProducto(e, 4, r.id); await e.pool.query('UPDATE products SET name=$2 WHERE id=$1', [p.id, nombre]); }
    const lista = async (q = '') => ok(await pedir('GET', `/api/menu/restaurants${q}`)).restaurants; const nombres = async (q) => (await lista(q)).map((r) => r.name);
    const todos = await lista(); const de = (r) => todos.find((x) => x.id === r.id);
    comprobar(!de(suspendido) && de(abierto).accepts_orders && !de(cerrado).is_open && de(cerrado).opens_at && de(pausado).is_open && !de(pausado).accepts_orders && /Sin gas/.test(de(pausado).reason), JSON.stringify(todos));
    comprobar(de(abierto).delivery_fee === 2.5 && de(abierto).min_order === 5 && de(abierto).prep_minutes === 20 && !/commission|busy_minutes/.test(JSON.stringify(todos)), 'ficha publica');
    comprobar((await nombres('?search=LIMON')).join() === 'Fonda Ñandú' && (await nombres('?search=nandu')).join() === 'Fonda Ñandú' && (await lista('?search=limon'))[0].matches.join() === 'Sopa de limón', 'busqueda');
    comprobar((await nombres('?cuisine=Mariscos')).sort().join() === 'Cerrado,Pausado' && !(await nombres('?open=true')).includes('Pausado') && (await nombres('?search=%25')).length === 0, 'filtros');
    const pagina = ok(await pedir('GET', `/api/menu/restaurants/${abierto.id}`)); comprobar(pagina.categories[0].products[0].name === 'Sopa de limón' && pagina.restaurant.hours.length === 7, 'pagina');
    ok(await pedir('GET', `/api/menu/restaurants/${suspendido.id}`), 404); ok(await pedir('GET', '/api/menu/restaurants/x'), 404);
    const p = (await e.bases.menu.query('SELECT id FROM products WHERE restaurant_id=$1', [suspendido.id])).rows[0].id; ok(await pedir('GET', `/api/menu/products/${p}`), 404);
    comprobar(!ok(await pedir('GET', '/api/menu/products')).products.some((x) => x.id === p), 'el menu general muestra a un suspendido');
    comprobar(ok(await pedir('GET', `/api/menu/restaurants/${abierto.id}/schedule`)).days.length >= 7, 'sin horas para programar');
    return [true, 'ok'];
  }],
  ['R3', 'El restaurante cambia su ficha, horario, pausa, cocina ocupada y agotados; la pausa termina sola', async (e) => {
    const l = await crearLocal(e); const yo = como(l.cuenta); const publico = async () => ok(await pedir('GET', `/api/menu/restaurants/${l.id}`)); const ficha = async () => (await publico()).restaurant;
    ok(await yo('PATCH', '/api/menu/mine/profile', { description: 'Nueva', min_order: 7.5, prep_minutes: 30 })); let f = await ficha(); comprobar(f.description === 'Nueva' && f.min_order === 7.5 && f.prep_minutes === 30, 'ficha');
    for (const mal of [{ min_order: -1 }, { min_order: '5' }, { prep_minutes: 2 }, { prep_minutes: 10.5 }, {}]) ok(await yo('PATCH', '/api/menu/mine/profile', mal), 400);
    ok(await yo('POST', '/api/menu/mine/busy', { extra_minutes: 15, minutes: 60 })); f = await ficha(); comprobar(f.prep_minutes === 45 && f.is_busy, 'cocina ocupada');
    ok(await yo('DELETE', '/api/menu/mine/busy')); comprobar((await ficha()).prep_minutes === 30, 'sigue ocupada');
    ok(await yo('POST', '/api/menu/mine/pause', { minutes: 30 }), 400); ok(await yo('POST', '/api/menu/mine/pause', { minutes: 30, reason: 'Se fue la luz' }));
    f = await ficha(); comprobar(!f.accepts_orders && /Se fue la luz/.test(f.reason) && Math.abs(new Date(f.paused_until) - Date.now() - 18e5) < 1e4, 'pausa');
    await e.pool.query("UPDATE restaurants SET paused_until = NOW() - INTERVAL '1 second' WHERE id=$1", [l.id]); comprobar((await ficha()).accepts_orders, 'la pausa vencida sigue');
    ok(await yo('PUT', '/api/menu/mine/hours', { hours: [] })); comprobar(!(await ficha()).is_open, 'sin horario sigue abierto'); ok(await yo('PUT', '/api/menu/mine/hours', { hours: [{ day_of_week: 9, opens: '08:00', closes: '09:00' }] }), 400);
    ok(await yo('PUT', '/api/menu/mine/hours', { hours: T.TODO_EL_DIA })); comprobar((await ficha()).always_open, '24 horas');
    const p = l.producto.id; const estado = async (state) => { ok(await yo('PATCH', `/api/menu/mine/products/${p}/stock`, { state })); return (await publico()).categories[0]?.products[0]; };
    const hoy = await estado('today'); const hasta = (await e.pool.query('SELECT sold_out_until FROM products WHERE id=$1', [p])).rows[0].sold_out_until; const manana = new Date(); manana.setHours(24, 0, 0, 0);
    comprobar(hoy.sold_out === true && hasta.getTime() === manana.getTime(), `agotado hoy hasta ${hasta}`); comprobar(await estado('indefinite') === undefined, 'agotado sin fecha se ve'); comprobar((await estado('available')).sold_out === false, 'no vuelve');
    await estado('today'); await e.pool.query("UPDATE products SET sold_out_until = NOW() - INTERVAL '1 second' WHERE id=$1", [p]); comprobar((await publico()).categories[0].products[0].sold_out === false, 'no vuelve solo');
    const x = ok(await yo('POST', `/api/menu/mine/products/${p}/extras`, { name: 'Queso', price: 1 }), 201).extra; const extras = async () => ok(await pedir('GET', `/api/menu/products/${p}`)).product.extras.length;
    comprobar(await extras() === 1, 'extra'); ok(await yo('PATCH', `/api/menu/mine/extras/${x.id}/stock`, { state: 'today' })); comprobar(await extras() === 0, 'extra agotado'); ok(await yo('PATCH', `/api/menu/mine/extras/${x.id}/stock`, { state: 'nunca' }), 400);
    const c = ok(await yo('POST', '/api/menu/mine/categories', { name: 'Sopas' }), 201).category; const n = ok(await yo('POST', '/api/menu/mine/products', { name: 'Locro', price: 3.5, category_id: c.id }), 201).product;
    comprobar(n.restaurant_id === l.id, 'el producto quedo en otro'); ok(await yo('PUT', `/api/menu/mine/products/${n.id}`, { name: 'Locro', price: 4, category_id: c.id })); ok(await yo('DELETE', `/api/menu/mine/products/${n.id}`)); ok(await yo('DELETE', `/api/menu/mine/categories/${c.id}`));
    return [true, 'ok'];
  }],
  ['R4', 'Un restaurante no ve ni cambia el menu, la ficha ni los horarios de otro, ni su propia comision', async (e) => {
    const a = await crearLocal(e); const b = await crearLocal(e); const yo = como(a.cuenta); const id = b.producto.id; const cat = b.producto.category_id;
    const x = (await e.pool.query("INSERT INTO product_extras (product_id,name,price) VALUES ($1,'Ajeno',1) RETURNING id", [id])).rows[0].id;
    const foto = async () => JSON.stringify([await e.bases.menu.query('SELECT * FROM restaurants WHERE id=$1', [b.id]), await e.bases.menu.query('SELECT * FROM restaurant_hours WHERE restaurant_id=$1 ORDER BY id', [b.id]), await e.bases.menu.query('SELECT * FROM categories WHERE restaurant_id=$1 ORDER BY id', [b.id]),
      await e.bases.menu.query('SELECT * FROM products WHERE restaurant_id=$1 ORDER BY id', [b.id]), await e.bases.menu.query('SELECT e.* FROM product_extras e JOIN products p ON p.id=e.product_id WHERE p.restaurant_id=$1', [b.id])].map((r) => r.rows));
    const antes = await foto(); const q = `?restaurant_id=${b.id}`; const malas = []; const mio = '/api/menu/mine';
    for (const [m, ruta, cuerpo] of [
      ['PUT', `/categories/${cat}`, { name: 'x' }], ['DELETE', `/categories/${cat}`], ['PUT', `/products/${id}`, { name: 'x', price: 1, category_id: cat }], ['DELETE', `/products/${id}`], ['PATCH', `/products/${id}/availability`, {}],
      ['PATCH', `/products/${id}/stock`, { state: 'indefinite' }], ['POST', `/products/${id}/extras`, { name: 'x', price: 1 }], ['PUT', `/extras/${x}`, { name: 'x', price: 0 }], ['PATCH', `/extras/${x}/stock`, { state: 'today' }], ['DELETE', `/extras/${x}`], ['GET', `/products/${id}/extras`],
    ]) { const r = await yo(m, `${mio}${ruta}${q}`, cuerpo); if (r.estado !== 404) malas.push(`${m} ${ruta} (${r.estado})`); }
    ok(await yo('POST', `${mio}/products${q}`, { name: 'Intruso', price: 1, category_id: cat, restaurant_id: b.id }), 400); ok(await yo('PUT', `${mio}/products/${a.producto.id}`, { name: 'x', price: 1, category_id: cat }), 400);
    const c = ok(await yo('POST', `${mio}/categories${q}`, { name: 'Mia', restaurant_id: b.id }), 201).category; if (c.restaurant_id !== a.id) malas.push('creo una categoria ajena');
    for (const ruta of ['/categories', '/products', '/profile']) { const r = await yo('GET', `${mio}${ruta}${q}`); if (r.texto.includes(b.id) || r.texto.includes('Ajeno') || r.estado !== 200) malas.push(`GET ${ruta} muestra lo ajeno`); }
    ok(await yo('PUT', `${mio}/hours${q}`, { hours: [], restaurant_id: b.id })); ok(await yo('POST', `${mio}/pause${q}`, { minutes: 30, reason: 'x', restaurant_id: b.id }));
    for (const campo of ['commission_rate', 'tax_rate', 'delivery_fee', 'status', 'name', 'id', 'paused_until']) ok(await yo('PATCH', `${mio}/profile`, { [campo]: 0, min_order: 1 }), 403);
    ok(await yo('PATCH', `/api/menu/admin/restaurants/${a.id}`, { commission_rate: 0 }), 403); ok(await yo('PATCH', `/api/menu/admin/restaurants/${a.id}/status`, { status: 'active' }), 403);
    if (await foto() !== antes) malas.push('cambio algo del otro restaurante');
    const yoAhora = (await e.bases.menu.query('SELECT commission_rate, min_order FROM restaurants WHERE id=$1', [a.id])).rows[0]; comprobar(Number(yoAhora.commission_rate) === 0.2 && Number(yoAhora.min_order) === 0, 'cambio su comision');
    // La cuenta manda, no el token: si pasa a otro restaurante o deja de serlo, el token viejo no sirve para el anterior
    await e.pool.query("UPDATE users SET role='customer', restaurant_id=NULL WHERE id=$1", [a.cuenta.id]); ok(await yo('GET', `${mio}/profile`), 403);
    return [malas.length === 0, malas.join('; ') || 'todo lo ajeno responde 404'];
  }],
  ['R5', 'El panel del restaurante rechaza a clientes, repartidores y administradores', async (e) => {
    const { todasLasRutas } = require('./flujos'); const rutas = todasLasRutas(e.backend).filter((r) => /^\/api\/(menu\/mine|restaurant)(\/|$)/.test(r.ruta)); const malas = [];
    const quienes = [await crearUsuario(e), await crearUsuario(e, { role: 'delivery' }), await crearUsuario(e, { role: 'admin' })];
    for (const r of rutas) for (const u of quienes) { const x = await pedir(r.metodo, r.ruta, { token: u.token, ...(r.metodo !== 'GET' && { cuerpo: {} }) }); if (x.estado !== 403) malas.push(`${u.role} ${r.metodo} ${r.ruta} (${x.estado})`); }
    return [malas.length === 0 && rutas.length >= 20, malas.join('; ') || `${rutas.length} rutas`];
  }],
  ['R6', 'El administrador crea un restaurante y su cuenta, la persona pone su contrasena, y se fija la comision', async (e) => {
    const a = como(await crearUsuario(e, { role: 'admin' })); const correo = 'local@prueba.invalid';
    const r = ok(await a('POST', '/api/menu/admin/restaurants', { name: 'Recien llegado', cuisine: 'Pizza' }), 201).restaurant; comprobar(r.commission_rate === 0.2 && r.delivery_fee === 2.5 && r.tax_rate === 0.15 && r.status === 'active', JSON.stringify(r));
    ok(await a('POST', '/api/menu/admin/restaurants', { name: 'RECIEN llegado' }), 409); for (const mal of [{}, { name: 'x', commission_rate: 0.9 }, { name: 'x', delivery_fee: -1 }]) ok(await a('POST', '/api/menu/admin/restaurants', mal), 400);
    comprobar(ok(await a('PATCH', `/api/menu/admin/restaurants/${r.id}`, { commission_rate: 0.12 })).restaurant.commission_rate === 0.12, 'comision');
    const crear = (mas) => a('POST', '/api/users/restaurant-accounts', { restaurant_id: r.id, name: 'Local', email: correo, ...mas });
    ok(await crear({ restaurant_id: '00000000-0000-4000-8000-000000000000' }), 404); ok(await crear({ email: 'x' }), 400); const cuenta = ok(await crear(), 201).account; ok(await crear({ email: 'otro@prueba.invalid' }), 409);
    const enlace = (await T.leerCorreo(e, correo)).texto.match(/http\S+/)[0]; ok(await a('POST', `/api/users/restaurant-accounts/${cuenta.id}/invitation`, {})); await T.pausa(200);
    const token = (u) => new URL(u).searchParams.get('token'); ok(await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token: token(enlace), newPassword: CLAVE } }), 400); // el nuevo anula al anterior
    const nuevo = (await T.correosDe(e, correo)).map((m) => m.texto.match(/http\S+/)[0]).find((u) => u !== enlace); ok(await pedir('POST', '/api/auth/password-reset/reset', { cuerpo: { token: token(nuevo), newPassword: CLAVE } }));
    const s = ok(await pedir('POST', '/api/auth/login', { cuerpo: { email: correo, password: CLAVE } })); comprobar(s.user.role === 'restaurant', 'rol'); comprobar(ok(await pedir('GET', '/api/menu/mine/profile', { token: s.accessToken })).restaurant.id === r.id, 'entro a otro');
    ok(await a('PATCH', `/api/users/${cuenta.id}/role`, { role: 'restaurant' }), 400); ok(await a('PATCH', `/api/users/${cuenta.id}/role`, { role: 'customer' })); ok(await pedir('GET', '/api/menu/mine/profile', { token: s.accessToken }), 403);
    comprobar(ok(await a('GET', '/api/users/restaurant-accounts')).accounts.every((x) => x.id !== cuenta.id), 'sigue como cuenta'); ok(await a('PATCH', `/api/menu/admin/restaurants/${r.id}/status`, { status: 'suspended' })); ok(await pedir('GET', `/api/menu/restaurants/${r.id}`), 404);
    return [true, 'ok'];
  }],
];

module.exports = { restaurantes, comprobar, ok, como };
