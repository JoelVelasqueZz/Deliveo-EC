// Lo que otros servicios pueden preguntar sobre las cuentas. No se publica en el gateway.
const pool = require('../configuracion/base-de-datos');
const { rechazar, esUuid } = require('../servicios/interno');

const contarUsuarios = async () => {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM users');
  return rows[0];
};

// Nombre y contacto de varias cuentas a la vez
const usuariosPorId = async (req) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.every(esUuid)) throw rechazar(400, 'Identificadores inválidos');
  const { rows } = await pool.query('SELECT id, name, email, phone FROM users WHERE id = ANY($1::uuid[])', [ids]);
  return { usuarios: rows };
};

// Cuentas cuyo nombre o correo contiene un texto
const buscarUsuarios = async (req) => {
  const { rows } = await pool.query(
    "SELECT id FROM users WHERE strpos(LOWER(name || ' ' || email), LOWER($1)) > 0", [String(req.body.texto)]);
  return { ids: rows.map((u) => u.id) };
};

// Quién es y si puede entrar: lo piden los demás servicios en cada petición con sesión
const usuarioPorId = async (req) => {
  const { rows } = esUuid(req.params.id)
    ? await pool.query('SELECT id, email, role, is_active, restaurant_id FROM users WHERE id = $1', [req.params.id]) : { rows: [] };
  if (rows.length === 0) throw rechazar(404, 'Usuario no encontrado');
  return { usuario: rows[0] };
};

const administradores = async () => {
  const { rows } = await pool.query("SELECT id FROM users WHERE role = 'admin' AND is_active = true");
  return { ids: rows.map((u) => u.id) };
};

const cuentaDeRestaurante = async (req) => {
  const { rows } = esUuid(req.params.id)
    ? await pool.query("SELECT id FROM users WHERE restaurant_id = $1 AND role = 'restaurant' AND is_active = true", [req.params.id]) : { rows: [] };
  return { id: rows[0]?.id ?? null };
};

// Para el reporte de clientes. Con ?desde y ?hasta, solo los registrados en esas fechas.
const clientes = async (req) => {
  const { desde, hasta } = req.query;
  const { rows } = await pool.query(
    `SELECT id, name, email, phone, is_active FROM users
     WHERE role = 'customer' ${desde ? 'AND created_at >= $1::date AND created_at < $2::date + 1' : ''}
     ORDER BY name, id`, desde ? [desde, hasta] : []);
  return { clientes: rows };
};

module.exports = { contarUsuarios, usuariosPorId, buscarUsuarios, usuarioPorId, administradores, cuentaDeRestaurante, clientes };
