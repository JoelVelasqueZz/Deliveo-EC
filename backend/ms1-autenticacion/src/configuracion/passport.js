const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const pool = require('./base-de-datos');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { leerApp } = require('../servicios/apps');

// El "state" ata la ida y la vuelta de Google al mismo navegador, con una cookie.
// Sin él, un atacante puede hacer que la víctima entre en la cuenta del atacante.
const COOKIE = 'google_state';
const opcionesCookie = {
  httpOnly: true,
  sameSite: 'lax',
  secure: (process.env.GOOGLE_CALLBACK_URL || '').startsWith('https:'),
  path: '/api/auth/google'
};
// La cookie es "state", o "state.app.reto" si empezó en una app del celular.
const leerCookie = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1).split('.') ?? [];
const estadoEnCookie = {
  store(req, callback) {
    const state = crypto.randomBytes(32).toString('hex');
    const { app, reto } = req.deApp || {};
    req.res.cookie(COOKIE, app ? `${state}.${app}.${reto}` : state, { ...opcionesCookie, maxAge: 10 * 60 * 1000 });
    callback(null, state);
  },
  verify(req, state, callback) {
    const [esperado] = leerCookie(req);
    req.res.clearCookie(COOKIE, opcionesCookie);
    if (!esperado || typeof state !== 'string' || esperado !== state) {
      return callback(null, false, { message: 'state inválido' });
    }
    callback(null, true);
  }
};

// Sin credenciales la librería no arranca: el servicio funciona igual, sin el botón de Google.
passport.googleActivo = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
if (passport.googleActivo) passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL,
      store: estadoEnCookie,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails?.[0]?.value?.toLowerCase();
        // Un correo sin verificar no demuestra que la cuenta sea de quien entra.
        if (!email || String(profile._json?.email_verified) !== 'true') {
          return done(null, false);
        }

        const result = await pool.query(
          `SELECT * FROM users WHERE google_id = $1 OR email = $2
           ORDER BY (google_id IS NOT DISTINCT FROM $1) DESC LIMIT 1`,
          [profile.id, email]
        );

        if (result.rows.length > 0) {
          const user = result.rows[0];
          if (!user.is_active || (user.google_id && user.google_id !== profile.id)) {
            return done(null, false);
          }
          if (!user.google_id) {
            await pool.query('UPDATE users SET google_id = $1 WHERE id = $2', [profile.id, user.id]);
          }
          return done(null, user);
        }

        // Crear nuevo usuario, con una contraseña al azar que nadie conoce
        const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
        const insertResult = await pool.query(
          `INSERT INTO users (email, password_hash, has_password, name, google_id, is_active, role)
           VALUES ($1, $2, false, $3, $4, true, 'customer')
           RETURNING *`,
          [email, passwordHash, profile.displayName || email, profile.id]
        );
        return done(null, insertResult.rows[0]);
      } catch (error) {
        return done(error, null);
      }
    }
  )
);

/** La app del celular que empezó, según la cookie del navegador. Null si fue la web. */
passport.appDeLaVuelta = (req) => {
  const [, app, reto] = leerCookie(req);
  return leerApp({ app, reto }) || null;
};

module.exports = passport;
