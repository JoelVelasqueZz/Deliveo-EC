// Enlaces de un solo uso para poner la contraseña: al recuperarla y al estrenar la cuenta de un restaurante.
const crypto = require('crypto');

/** En la base solo se guarda la huella: quien la lea no puede usar el enlace. */
const huella = (token) => crypto.createHash('sha256').update(token).digest('hex');

/** Crea un enlace nuevo y anula los anteriores de esa cuenta. */
const crearEnlace = async (db, userId, horas) => {
  const token = crypto.randomBytes(32).toString('hex');
  await db.query('UPDATE password_reset_tokens SET is_used = true WHERE user_id = $1 AND is_used = false', [userId]);
  await db.query(
    'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, NOW() + MAKE_INTERVAL(hours => $3))',
    [userId, huella(token), horas]
  );
  return `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
};

module.exports = { crearEnlace, huella };
