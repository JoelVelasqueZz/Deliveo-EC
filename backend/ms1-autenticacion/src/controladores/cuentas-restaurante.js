// La cuenta con la que un restaurante entra a su panel. La crea un administrador, sin conocer la contraseña:
// la persona la elige con el enlace que recibe por correo.
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const pool = require('../configuracion/base-de-datos');
const { pedir, responderFallo, esUuid } = require('../servicios/interno');
const { crearEnlace } = require('../servicios/enlaces-contrasena');
const correo = require('../servicios/correos-cuenta');

const HORAS_INVITACION = 48;
const CAMPOS = 'id, restaurant_id, name, email, is_active, last_login';

const getRestaurantAccounts = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${CAMPOS} FROM users WHERE role = 'restaurant' ORDER BY name`);
    res.json({ success: true, accounts: rows });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener las cuentas de restaurante');
  }
};

const invitar = async (db, cuenta, restaurante) => {
  const enlace = await crearEnlace(db, cuenta.id, HORAS_INVITACION);
  return () => correo.enviarInvitacion(cuenta.email, cuenta.name, restaurante, enlace, HORAS_INVITACION);
};

const createRestaurantAccount = async (req, res) => {
  const { restaurant_id: restaurantId, name, email } = req.body;
  if (!esUuid(restaurantId)) return res.status(400).json({ error: 'Restaurante inválido' });
  if (typeof name !== 'string' || !name.trim() || name.length > 100) return res.status(400).json({ error: 'El nombre es requerido' });
  if (typeof email !== 'string' || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return res.status(400).json({ error: 'Email inválido' });

  let client;
  try {
    const { restaurantes: [restaurante] } = await pedir('menu', '/restaurantes/consulta', { metodo: 'POST', cuerpo: { consultas: [{ id: restaurantId }] } });
    if (!restaurante) return res.status(404).json({ error: 'Restaurante no encontrado' });

    // Una contraseña al azar que nadie conoce: hasta usar el enlace no se puede entrar
    const hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    client = await pool.connect();
    await client.query('BEGIN');
    const { rows: [cuenta] } = await client.query(
      `INSERT INTO users (email, password_hash, has_password, name, role, restaurant_id)
       VALUES ($1, $2, false, $3, 'restaurant', $4) RETURNING ${CAMPOS}`,
      [email.trim().toLowerCase(), hash, name.trim(), restaurantId]
    );
    const enviar = await invitar(client, cuenta, restaurante.name);
    await client.query('COMMIT');
    enviar().catch((error) => console.error('Error al enviar la invitación:', error.message));
    res.status(201).json({ success: true, message: `Cuenta creada. Enviamos a ${cuenta.email} un enlace para que ponga su contraseña`, account: cuenta });
  } catch (error) {
    await client?.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') {
      return res.status(409).json({ error: error.constraint === 'users_restaurant_id_key' ? 'Ese restaurante ya tiene una cuenta' : 'El email ya está registrado' });
    }
    responderFallo(res, error, 'Error al crear la cuenta');
  } finally {
    client?.release();
  }
};

/** Si el enlace venció o se perdió. */
const resendInvitation = async (req, res) => {
  try {
    const { rows: [cuenta] } = esUuid(req.params.id)
      ? await pool.query(`SELECT ${CAMPOS} FROM users WHERE id = $1 AND role = 'restaurant' AND is_active = true`, [req.params.id]) : { rows: [] };
    if (!cuenta) return res.status(404).json({ error: 'Cuenta no encontrada' });
    const enviar = await invitar(pool, cuenta, cuenta.name);
    enviar().catch((error) => console.error('Error al enviar la invitación:', error.message));
    res.json({ success: true, message: `Enviamos otro enlace a ${cuenta.email}` });
  } catch (error) {
    responderFallo(res, error, 'Error al reenviar la invitación');
  }
};

module.exports = { getRestaurantAccounts, createRestaurantAccount, resendInvitation };
