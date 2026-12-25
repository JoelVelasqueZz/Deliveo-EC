// Lo que otros servicios pueden pedir al menú. No se publica en el gateway.
const pool = require('../configuracion/base-de-datos');
const { rechazar, esUuid } = require('../servicios/interno');
const { buscarRestaurantes, minutosDe } = require('../servicios/restaurantes');
const { estadoActual, motivoSinProgramar, abiertoA } = require('../servicios/horarios');
const { EN_VENTA, AGOTADO, EXTRA_DISPONIBLE } = require('../servicios/productos-en-venta');

/** Lo que pedidos necesita de un restaurante para cobrar. "motivo" dice por qué no se puede pedir ahora, o a esa hora. */
const paraPedidos = (r, cuando) => ({
  id: r.id, name: r.name, status: r.status, address: r.address, city: r.city,
  commission_rate: Number(r.commission_rate), tax_rate: Number(r.tax_rate), delivery_fee: Number(r.delivery_fee), min_order: Number(r.min_order),
  minutos: minutosDe(r), minutos_extra: minutosDe(r) - r.prep_minutes,
  motivo: cuando ? motivoSinProgramar(r, r.hours, cuando) : estadoActual(r, r.hours).reason
});

// Productos y extras por id. "disponible" es la misma regla que ve el cliente en el menú.
const consultarProductos = async (req) => {
  const { productos = [], extras = [], cuando } = req.body;
  if (![productos, extras].every((lista) => Array.isArray(lista) && lista.every(esUuid))) throw rechazar(400, 'Identificadores inválidos');
  const [p, e] = await Promise.all([
    pool.query(
      `SELECT p.id, p.restaurant_id, p.name, p.price, p.preparation_time, c.name AS category_name,
              p.image_url, (${EN_VENTA} AND NOT ${AGOTADO}) AS disponible
       FROM products p JOIN restaurants r ON r.id = p.restaurant_id LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ANY($1::uuid[])`, [productos]),
    pool.query(`SELECT e.id, e.product_id, e.name, e.price, (${EXTRA_DISPONIBLE}) AS disponible FROM product_extras e WHERE e.id = ANY($1::uuid[])`, [extras])
  ]);
  const restaurantes = await buscarRestaurantes('r.id = ANY($1::uuid[])', [[...new Set(p.rows.map((x) => x.restaurant_id))]]);
  return { productos: p.rows, extras: e.rows, restaurantes: restaurantes.map((r) => paraPedidos(r, cuando)) };
};

const restaurantes = async () => ({ restaurantes: (await buscarRestaurantes()).map(({ id, name, status }) => ({ id, name, status })) });

/** Cómo está cada restaurante ahora, y si a la hora de un programado estará abierto. */
const consultarRestaurantes = async (req) => {
  const { consultas } = req.body;
  if (!Array.isArray(consultas) || !consultas.every((c) => esUuid(c?.id))) throw rechazar(400, 'Identificadores inválidos');
  const filas = new Map((await buscarRestaurantes('r.id = ANY($1::uuid[])', [consultas.map((c) => c.id)])).map((r) => [r.id, r]));
  return {
    restaurantes: consultas.filter((c) => filas.has(c.id)).map(({ id, cuando }) => {
      const r = filas.get(id);
      return { ...paraPedidos(r), abierto_entonces: cuando ? abiertoA(r.hours, cuando) : null };
    })
  };
};

const categorias = async (req) => {
  const { restaurante } = req.query;
  if (restaurante !== undefined && !esUuid(restaurante)) throw rechazar(400, 'Restaurante inválido');
  const { rows } = await pool.query('SELECT id, name FROM categories WHERE $1::uuid IS NULL OR restaurant_id = $1 ORDER BY name ASC', [restaurante ?? null]);
  return { categorias: rows };
};

const productosDeCategoria = async (req) => {
  if (!esUuid(req.params.id)) return { ids: [] };
  const { rows } = await pool.query('SELECT id FROM products WHERE category_id = $1', [req.params.id]);
  return { ids: rows.map((p) => p.id) };
};

// Se elimina la cuenta en ms1-autenticacion
const olvidarUsuario = async (req) => {
  await pool.query('DELETE FROM favorites WHERE user_id = $1', [req.params.id]);
};

module.exports = { consultarProductos, restaurantes, consultarRestaurantes, categorias, productosDeCategoria, olvidarUsuario };
