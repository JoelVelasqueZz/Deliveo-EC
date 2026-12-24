const pool = require('../configuracion/base-de-datos');
const { horasParaProgramar, revisarHorario } = require('../servicios/horarios');
const { buscarRestaurantes, restaurantePorId, calificaciones, paraTodos, paraPanel } = require('../servicios/restaurantes');
const { EN_VENTA, AGOTADO } = require('../servicios/productos-en-venta');
const { pedir, responderFallo, esUuid } = require('../servicios/interno');

const NO_ENCONTRADO = { error: 'Restaurante no encontrado' };
// Buscar "limon" encuentra "Limón"
const sinTildes = (columna) => `translate(lower(${columna}), 'áéíóúüñ', 'aeiouun')`;
const normalizar = (texto) => texto.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ============================================
// LO QUE VE CUALQUIERA
// ============================================
const getRestaurants = async (req, res) => {
  try {
    const { search, cuisine, open } = req.query;
    const buscado = typeof search === 'string' ? normalizar(search) : '';
    const [filas, notas] = await Promise.all([buscarRestaurantes("r.status = 'active'"), calificaciones()]);
    let lista = filas.map((r) => paraTodos(r, notas));
    // Las opciones del filtro son siempre todas, aunque la búsqueda deje pocas
    const cuisines = [...new Set(lista.map((r) => r.cuisine).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

    if (buscado) {
      const { rows: platos } = await pool.query(
        `SELECT p.restaurant_id, p.name FROM products p JOIN restaurants r ON r.id = p.restaurant_id LEFT JOIN categories c ON c.id = p.category_id
         WHERE ${EN_VENTA} AND (strpos(${sinTildes('p.name')}, $1) > 0 OR strpos(${sinTildes("COALESCE(p.description, '')")}, $1) > 0)
         ORDER BY p.name`, [buscado]);
      lista = lista
        .map((r) => ({ ...r, matches: platos.filter((p) => p.restaurant_id === r.id).map((p) => p.name).slice(0, 3) }))
        .filter((r) => r.matches.length > 0 || normalizar(`${r.name} ${r.cuisine ?? ''} ${r.description ?? ''}`).includes(buscado));
    }
    if (typeof cuisine === 'string' && cuisine) lista = lista.filter((r) => r.cuisine === cuisine);
    if (open === 'true') lista = lista.filter((r) => r.accepts_orders);
    // Primero los que pueden recibir un pedido ahora
    lista.sort((a, b) => Number(b.accepts_orders) - Number(a.accepts_orders));
    res.json({ restaurants: lista, total: lista.length, cuisines });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener restaurantes');
  }
};

const getRestaurantById = async (req, res) => {
  try {
    const { id } = req.params;
    const r = esUuid(id) ? await restaurantePorId(id) : null;
    if (r?.status !== 'active') return res.status(404).json(NO_ENCONTRADO);
    const [{ rows: categorias }, { rows: productos }, notas] = await Promise.all([
      pool.query('SELECT id, name, description, image_url FROM categories WHERE restaurant_id = $1 AND is_active = true ORDER BY display_order, name', [id]),
      pool.query(
        `SELECT p.id, p.name, p.description, p.price, p.image_url, p.preparation_time, p.calories, p.category_id, ${AGOTADO} AS sold_out,
                EXISTS (SELECT 1 FROM product_extras e WHERE e.product_id = p.id AND e.is_available) AS has_extras
         FROM products p JOIN restaurants r ON r.id = p.restaurant_id LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.restaurant_id = $1 AND ${EN_VENTA} ORDER BY p.name`, [id]),
      calificaciones()
    ]);
    const conNota = productos.map((p) => ({ ...p, rating: notas.productos[p.id]?.promedio ?? null, rating_count: notas.productos[p.id]?.total ?? 0 }));
    res.json({
      restaurant: { ...paraTodos(r, notas), hours: r.hours },
      categories: categorias.map((c) => ({ ...c, products: conNota.filter((p) => p.category_id === c.id) })).filter((c) => c.products.length > 0),
    });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener el restaurante');
  }
};

const getScheduleOptions = async (req, res) => {
  try {
    const r = esUuid(req.params.id) ? await restaurantePorId(req.params.id) : null;
    if (r?.status !== 'active') return res.status(404).json(NO_ENCONTRADO);
    res.json({ days: horasParaProgramar(r, r.hours) });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener las horas disponibles');
  }
};

// ============================================
// CAMBIOS EN LA FICHA
// ============================================
const texto = (maximo) => (v) => (v === null || (typeof v === 'string' && v.length <= maximo) ? { valor: v?.trim() || null } : null);
const numero = (minimo, maximo, entero = false) => (v) => (typeof v === 'number' && v >= minimo && v <= maximo && (!entero || Number.isInteger(v)) ? { valor: v } : null);
// Lo que cambia el propio restaurante
const DEL_RESTAURANTE = {
  description: texto(500), address: texto(255), city: texto(100), image_url: texto(500),
  min_order: numero(0, 500), prep_minutes: numero(5, 180, true)
};
// Lo que solo cambia un administrador
const DEL_ADMIN = {
  name: (v) => (typeof v === 'string' && v.trim() && v.length <= 255 ? { valor: v.trim() } : null),
  cuisine: texto(50), commission_rate: numero(0, 0.5), tax_rate: numero(0, 0.5), delivery_fee: numero(0, 50)
};
const NOMBRES = { min_order: 'el pedido mínimo', prep_minutes: 'el tiempo de preparación (de 5 a 180 minutos)', name: 'el nombre', commission_rate: 'la comisión (de 0 a 50 %)', tax_rate: 'el IVA', delivery_fee: 'el envío (de 0 a 50)' };

/** Los campos conocidos de una petición, ya revisados. Devuelve { error } o { campos }. */
const leerCampos = (cuerpo, reglas) => {
  const campos = {};
  for (const [campo, revisar] of Object.entries(reglas)) {
    if (cuerpo[campo] === undefined) continue;
    const leido = revisar(cuerpo[campo]);
    if (!leido) return { error: `Revisa ${NOMBRES[campo] || 'los datos: hay un texto demasiado largo'}` };
    campos[campo] = leido.valor;
  }
  return { campos };
};

const actualizar = async (id, campos) => {
  const columnas = Object.keys(campos);
  const { rowCount } = await pool.query(
    `UPDATE restaurants SET ${columnas.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...Object.values(campos)]);
  return rowCount > 0;
};
const NOMBRE_REPETIDO = (error) => error.code === '23505' && error.constraint === 'restaurants_nombre_unico';

/** Responde con la ficha completa, como queda después del cambio. */
const responderFicha = async (res, id, mensaje, codigo = 200) => {
  const r = await restaurantePorId(id);
  if (!r) return res.status(404).json(NO_ENCONTRADO);
  res.status(codigo).json({ ...(mensaje && { message: mensaje }), restaurant: paraPanel(r, await calificaciones()) });
};

// ============================================
// PANEL DEL RESTAURANTE: siempre sobre req.alcance
// ============================================
const conFallo = (mensaje, accion) => async (req, res) => {
  try { await accion(req, res); } catch (error) { responderFallo(res, error, mensaje); }
};

const getMyRestaurant = conFallo('Error al obtener tu restaurante', (req, res) => responderFicha(res, req.alcance));

const updateMyRestaurant = conFallo('Error al guardar los datos', async (req, res) => {
  const ajenos = Object.keys(req.body).filter((c) => !Object.hasOwn(DEL_RESTAURANTE, c));
  if (ajenos.length) return res.status(403).json({ error: 'Ese dato solo lo puede cambiar un administrador' });
  const { error, campos } = leerCampos(req.body, DEL_RESTAURANTE);
  if (error || Object.keys(campos).length === 0) return res.status(400).json({ error: error || 'No hay nada que cambiar' });
  await actualizar(req.alcance, campos);
  await responderFicha(res, req.alcance, 'Datos guardados');
});

const updateMyHours = conFallo('Error al guardar el horario', async (req, res) => {
  const { hours } = req.body;
  const error = revisarHorario(hours);
  if (error) return res.status(400).json({ error });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT 1 FROM restaurants WHERE id = $1 FOR UPDATE', [req.alcance]);
    await client.query('DELETE FROM restaurant_hours WHERE restaurant_id = $1', [req.alcance]);
    for (const { day_of_week, opens, closes } of hours) {
      await client.query('INSERT INTO restaurant_hours (restaurant_id, day_of_week, opens, closes) VALUES ($1, $2, $3, $4)', [req.alcance, day_of_week, opens, closes]);
    }
    await client.query('COMMIT');
  } catch (fallo) {
    await client.query('ROLLBACK').catch(() => {});
    throw fallo;
  } finally {
    client.release();
  }
  await responderFicha(res, req.alcance, 'Horario guardado');
});

const entero = (valor, minimo, maximo) => Number.isInteger(valor) && valor >= minimo && valor <= maximo;

const pauseMyRestaurant = conFallo('Error al pausar los pedidos', async (req, res) => {
  const { minutes, reason } = req.body;
  if (!entero(minutes, 5, 1440)) return res.status(400).json({ error: 'La pausa debe durar entre 5 minutos y 24 horas' });
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 200) return res.status(400).json({ error: 'Escribe el motivo de la pausa' });
  await pool.query('UPDATE restaurants SET paused_until = NOW() + MAKE_INTERVAL(mins => $2), pause_reason = $3 WHERE id = $1', [req.alcance, minutes, reason.trim()]);
  await responderFicha(res, req.alcance, 'Pedidos en pausa');
});
const resumeMyRestaurant = conFallo('Error al reanudar los pedidos', async (req, res) => {
  await pool.query('UPDATE restaurants SET paused_until = NULL, pause_reason = NULL WHERE id = $1', [req.alcance]);
  await responderFicha(res, req.alcance, 'Vuelves a recibir pedidos');
});

const setKitchenBusy = conFallo('Error al marcar la cocina ocupada', async (req, res) => {
  const { extra_minutes: extra, minutes } = req.body;
  if (!entero(extra, 5, 120)) return res.status(400).json({ error: 'Los minutos extra deben estar entre 5 y 120' });
  if (!entero(minutes, 5, 1440)) return res.status(400).json({ error: 'Indica cuánto durará: entre 5 minutos y 24 horas' });
  await pool.query('UPDATE restaurants SET busy_until = NOW() + MAKE_INTERVAL(mins => $2), busy_minutes = $3 WHERE id = $1', [req.alcance, minutes, extra]);
  await responderFicha(res, req.alcance, 'Cocina ocupada: se suman esos minutos');
});
const clearKitchenBusy = conFallo('Error al quitar la cocina ocupada', async (req, res) => {
  await pool.query('UPDATE restaurants SET busy_until = NULL, busy_minutes = 0 WHERE id = $1', [req.alcance]);
  await responderFicha(res, req.alcance, 'La cocina vuelve a su tiempo normal');
});

// ============================================
// ADMINISTRADOR
// ============================================
const getAllRestaurantsAdmin = conFallo('Error al obtener restaurantes', async (req, res) => {
  const [filas, notas] = await Promise.all([buscarRestaurantes(), calificaciones()]);
  res.json({ restaurants: filas.map((r) => paraPanel(r, notas)), total: filas.length });
});

const createRestaurant = conFallo('Error al crear el restaurante', async (req, res) => {
  const { error, campos } = leerCampos(req.body, { ...DEL_RESTAURANTE, ...DEL_ADMIN });
  if (error || !campos.name) return res.status(400).json({ error: error || 'El nombre es requerido' });
  const columnas = Object.keys(campos);
  try {
    const { rows: [{ id }] } = await pool.query(
      `INSERT INTO restaurants (${columnas.join(', ')}) VALUES (${columnas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`, Object.values(campos));
    await responderFicha(res, id, 'Restaurante creado', 201);
  } catch (fallo) {
    if (NOMBRE_REPETIDO(fallo)) return res.status(409).json({ error: 'Ya hay un restaurante con ese nombre' });
    throw fallo;
  }
});

const updateRestaurant = conFallo('Error al actualizar el restaurante', async (req, res) => {
  const { error, campos } = leerCampos(req.body, { ...DEL_RESTAURANTE, ...DEL_ADMIN });
  if (error || Object.keys(campos).length === 0) return res.status(400).json({ error: error || 'No hay nada que cambiar' });
  if (!esUuid(req.params.id)) return res.status(404).json(NO_ENCONTRADO);
  try {
    await actualizar(req.params.id, campos);
  } catch (fallo) {
    if (NOMBRE_REPETIDO(fallo)) return res.status(409).json({ error: 'Ya hay un restaurante con ese nombre' });
    throw fallo;
  }
  await responderFicha(res, req.params.id, 'Restaurante actualizado');
});

const setRestaurantStatus = conFallo('Error al cambiar el estado del restaurante', async (req, res) => {
  const { status } = req.body;
  if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'Estado inválido' });
  if (!esUuid(req.params.id) || !await actualizar(req.params.id, { status })) return res.status(404).json(NO_ENCONTRADO);
  // Los pedidos que aún no aceptó se cancelan. Si pedidos está apagado, lo revisará él mismo al volver.
  if (status === 'suspended') {
    await pedir('orders', `/restaurantes/${req.params.id}/suspendido`, { metodo: 'POST' })
      .catch((error) => console.error('Pedidos no se enteró de la suspensión todavía:', error.message));
  }
  await responderFicha(res, req.params.id, status === 'active' ? 'Restaurante activado' : 'Restaurante suspendido');
});

module.exports = {
  getRestaurants, getRestaurantById, getScheduleOptions,
  getMyRestaurant, updateMyRestaurant, updateMyHours, pauseMyRestaurant, resumeMyRestaurant, setKitchenBusy, clearKitchenBusy,
  getAllRestaurantsAdmin, createRestaurant, updateRestaurant, setRestaurantStatus
};
