const bcrypt = require('bcrypt');
const pool = require('../configuracion/base-de-datos');
const dosPasos = require('../servicios/dos-pasos');
const crearLimite = require('../servicios/limites');
const { abrirSesion, generateAccessToken, datosPublicos } = require('../servicios/sesiones');
const { responderError } = require('../servicios/error-api');

// Contraseñas fallidas por cuenta e IP, para que un atacante no bloquee a la víctima.
const loginsFallidos = crearLimite(10, 15);
// Se compara contra esto cuando la cuenta no existe, para que la respuesta tarde lo mismo.
const HASH_FICTICIO = bcrypt.hashSync('sin-cuenta', 10);

// ============================================
// REGISTRO DE USUARIO
// ============================================
const register = async (req, res) => {
  try {
    const { email, password, name, phone } = req.body;

    // Validaciones
    if (![email, password, name].every((v) => typeof v === 'string' && v)) {
      return res.status(400).json({ 
        error: 'Email, contraseña y nombre son obligatorios' 
      });
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Email inválido' });
    }

    // Validar longitud de contraseña
    if (password.length < 6) {
      return res.status(400).json({ 
        error: 'La contraseña debe tener al menos 6 caracteres' 
      });
    }

    // Verificar si el email ya existe
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ 
        error: 'El email ya está registrado' 
      });
    }

    // Encriptar contraseña
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Crear usuario
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, has_password, name, phone, role) 
       VALUES ($1, $2, true, $3, $4, $5) 
       RETURNING id, email, name, phone, role, created_at`,
      [email.toLowerCase(), passwordHash, name, phone || null, 'customer']
    );

    const user = result.rows[0];

    res.status(201).json({
      ...(await abrirSesion(user, req)),
      message: 'Usuario registrado exitosamente'
    });

  } catch (error) {
    console.error('Error en registro:', error.message);
    res.status(500).json({ error: 'Error al registrar usuario' });
  }
};

// ============================================
// LOGIN DE USUARIO
// ============================================
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validaciones
    if (![email, password].every((v) => typeof v === 'string' && v)) {
      return res.status(400).json({ 
        error: 'Email y contraseña son obligatorios' 
      });
    }

    const intento = `${req.ip}|${email.toLowerCase()}`;
    if (loginsFallidos.superado(intento)) {
      return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' });
    }
    // Se cuenta antes de comparar, para que muchas peticiones a la vez no pasen el límite.
    loginsFallidos.sumar(intento);

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1 AND is_active = true',
      [email.toLowerCase()]
    );
    const user = result.rows[0];
    const isValidPassword = await bcrypt.compare(password, user ? user.password_hash : HASH_FICTICIO);

    if (!user || !isValidPassword) {
      return res.status(401).json({
        error: 'Email o contraseña incorrectos'
      });
    }
    loginsFallidos.limpiar(intento);
    await dosPasos.recordarContrasena(user);

    // Con 2FA la contraseña no basta: la sesión se abre al verificar el código.
    if (dosPasos.tieneDosPasos(user)) {
      return res.json(await dosPasos.iniciar(user));
    }

    res.json({ ...(await abrirSesion(user, req)), message: 'Login exitoso' });

  } catch (error) {
    responderError(res, error, 'Error en login', 'Error al iniciar sesión');
  }
};

// ============================================
// OBTENER PERFIL DE USUARIO
// ============================================
const getProfile = async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await pool.query(
      `SELECT id, email, name, phone, role, created_at 
       FROM users 
       WHERE id = $1 AND is_active = true`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json({ user: result.rows[0] });

  } catch (error) {
    console.error('Error al obtener perfil:', error.message);
    res.status(500).json({ error: 'Error al obtener perfil' });
  }
};

// ============================================
// ACTUALIZAR PERFIL
// ============================================
const updateProfile = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { name, phone } = req.body;

    // El nombre no puede quedar vacío; el teléfono sí
    const nombreValido = name === undefined || (typeof name === 'string' && name.trim() && name.length <= 100);
    const telefonoValido = phone == null || (typeof phone === 'string' && phone.length <= 20);
    if (!nombreValido || !telefonoValido || (name === undefined && phone === undefined)) {
      return res.status(400).json({ error: 'Revisa el nombre y el teléfono' });
    }

    let query = 'UPDATE users SET updated_at = CURRENT_TIMESTAMP';
    const values = [];
    let paramCount = 1;

    if (name !== undefined) {
      query += `, name = $${paramCount}`;
      values.push(name.trim());
      paramCount++;
    }

    if (phone !== undefined) {
      query += `, phone = $${paramCount}`;
      values.push(phone || null);
      paramCount++;
    }

    query += ` WHERE id = $${paramCount} RETURNING id, email, name, phone, role, created_at`;
    values.push(userId);

    const result = await pool.query(query, values);

    res.json({
      message: 'Perfil actualizado exitosamente',
      user: result.rows[0]
    });

  } catch (error) {
    console.error('Error al actualizar perfil:', error.message);
    res.status(500).json({ error: 'Error al actualizar perfil' });
  }
};

// ============================================
// VERIFICAR SI USUARIO EXISTE (Para otros microservicios)
// ============================================
const verifyUser = async (req, res) => {
  try {
    const { userId } = req.params;

    // Cada quien solo puede ver sus datos; el administrador, los de cualquiera.
    if (req.user.role !== 'admin' && req.user.userId !== userId) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const result = await pool.query(
      'SELECT id, email, name, role FROM users WHERE id = $1 AND is_active = true',
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json({ user: result.rows[0] });

  } catch (error) {
    console.error('Error al verificar usuario:', error.message);
    res.status(500).json({ error: 'Error al verificar usuario' });
  }
};

// ============================================
// REFRESH TOKEN - Obtener nuevo access token
// ============================================
const refreshAccessToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token es requerido' });
    }

    // Buscar refresh token en BD
    const result = await pool.query(
      `SELECT rt.expires_at, u.id, u.email, u.role, u.name, u.phone, u.created_at
       FROM refresh_tokens rt
       JOIN users u ON rt.user_id = u.id
       WHERE rt.token = $1 AND rt.is_revoked = false AND u.is_active = true`,
      [refreshToken]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Refresh token inválido o revocado' });
    }

    const tokenData = result.rows[0];

    // Verificar si el token expiró
    if (new Date(tokenData.expires_at) < new Date()) {
      return res.status(401).json({ error: 'Refresh token expirado' });
    }

    // Generar nuevo access token
    const user = {
      id: tokenData.id,
      email: tokenData.email,
      role: tokenData.role,
      name: tokenData.name,
      phone: tokenData.phone,
      created_at: tokenData.created_at
    };

    const newAccessToken = generateAccessToken(user);

    res.json({
      message: 'Token renovado exitosamente',
      accessToken: newAccessToken,
      user: datosPublicos(user)
    });

  } catch (error) {
    console.error('Error al renovar token:', error.message);
    res.status(500).json({ error: 'Error al renovar token' });
  }
};

// ============================================
// LOGOUT - Revocar refresh token
// ============================================
const logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token es requerido' });
    }

    // Revocar el refresh token
    await pool.query(
      'UPDATE refresh_tokens SET is_revoked = true WHERE token = $1',
      [refreshToken]
    );

    res.json({ message: 'Logout exitoso' });

  } catch (error) {
    console.error('Error en logout:', error.message);
    res.status(500).json({ error: 'Error al cerrar sesión' });
  }
};

// ============================================
// LOGOUT ALL - Revocar todos los tokens del usuario
// ============================================
const logoutAll = async (req, res) => {
  try {
    const userId = req.user.userId;

    // Revocar todos los refresh tokens del usuario
    await pool.query(
      'UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1',
      [userId]
    );

    res.json({ message: 'Todas las sesiones cerradas exitosamente' });

  } catch (error) {
    console.error('Error en logout all:', error.message);
    res.status(500).json({ error: 'Error al cerrar todas las sesiones' });
  }
};

// ============================================
// ADMIN - Obtener todos los usuarios
// ============================================
const getAllUsers = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, email, name, phone, role, is_active, created_at, last_login
       FROM users
       ORDER BY created_at DESC`
    );

    res.json({
      success: true,
      users: result.rows,
      total: result.rows.length
    });

  } catch (error) {
    console.error('Error al obtener usuarios:', error.message);
    res.status(500).json({ error: 'Error al obtener usuarios' });
  }
};

// ============================================
// ADMIN - Obtener conteo de usuarios
// ============================================
const getUsersCount = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT COUNT(*) as count FROM users WHERE is_active = true'
    );

    res.json({
      success: true,
      count: parseInt(result.rows[0].count)
    });

  } catch (error) {
    console.error('Error al contar usuarios:', error.message);
    res.status(500).json({ error: 'Error al contar usuarios' });
  }
};

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  verifyUser,
  refreshAccessToken,
  logout,
  logoutAll,
  getAllUsers,
  getUsersCount
};