// Uso:  node base-de-datos/nombrar.js <correo> <admin|repartidor|cliente>
// Cambia el rol de una cuenta que ya se registró en la app. Sirve para el primer administrador, cuando todavía no hay nadie
// que pueda hacerlo desde el panel. Cierra sus sesiones y nunca deja la plataforma sin administrador.
const C = require('./comun');

const ROLES = { admin: ['admin', 'administrador'], repartidor: ['delivery', 'repartidor'], cliente: ['customer', 'cliente'] };

async function principal() {
  const [correo, rol] = process.argv.slice(2).map((x) => x.trim().toLowerCase());
  if (!correo || !Object.hasOwn(ROLES, rol ?? '') || process.argv.length > 4) throw new Error('usa: node base-de-datos/nombrar.js <correo> <admin|repartidor|cliente>');
  const [nuevo, nombre] = ROLES[rol];
  const cuentas = await C.conectar(C.urlDeParte('autenticacion'));
  const pedidos = await C.conectar(C.urlDeParte('pedidos'), { soloLectura: true });
  try {
    await cuentas.query('BEGIN');
    // Los administradores se bloquean también: dos cambios a la vez no pueden quitar a los dos últimos
    const { rows } = await cuentas.query("SELECT id, email, name, role, is_active FROM users WHERE LOWER(email) = $1 OR role = 'admin' ORDER BY id FOR UPDATE", [correo]);
    const u = rows.find((x) => x.email.toLowerCase() === correo);
    if (!u) throw new Error(`no hay ninguna cuenta con el correo ${correo}. Regístrala antes en la app`);
    if (!u.is_active) throw new Error('esa cuenta está desactivada. Actívala antes desde el panel, en Usuarios');
    if (u.role === nuevo) { console.log(`${u.name} ya es ${nombre}. No se ha cambiado nada.`); return; }
    if (u.role === 'restaurant') throw new Error('esa cuenta lleva un restaurante. Usa otra, o cámbiala desde el panel, en Usuarios');
    if (u.role === 'admin' && !rows.some((x) => x.id !== u.id && x.role === 'admin' && x.is_active)) throw new Error('es el único administrador. Nombra antes a otro');
    if (u.role === 'delivery') {
      const { rows: enCurso } = await pedidos.query("SELECT 1 FROM orders WHERE delivery_person_id = $1 AND status NOT IN ('delivered', 'cancelled') LIMIT 1", [u.id]);
      if (enCurso.length > 0) throw new Error('tiene una entrega en curso. Espera a que la termine');
    }
    await cuentas.query('UPDATE users SET role = $2 WHERE id = $1', [u.id, nuevo]);
    await cuentas.query('UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1 AND NOT is_revoked', [u.id]);
    await cuentas.query('COMMIT');
    console.log(`${u.name} (${u.email}) ahora es ${nombre}. Tiene que volver a iniciar sesión.`);
  } finally { await Promise.all([cuentas.end(), pedidos.end()]); } // cerrar sin confirmar lo deshace
}

principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
