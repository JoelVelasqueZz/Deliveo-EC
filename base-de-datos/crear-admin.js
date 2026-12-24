// Uso:  node base-de-datos/crear-admin.js
// Pide nombre, correo y contraseña, y crea una cuenta de administrador.
const path = require('path');
const C = require('./comun');
const bcrypt = require(path.join(C.RAIZ, 'backend/ms1-autenticacion/node_modules/bcrypt'));

async function principal() {
  const cliente = await C.conectar(C.urlDeParte('autenticacion'));
  try {
    const nombre = await C.preguntar('Nombre: ');
    const correo = (await C.preguntar('Correo: ')).toLowerCase();
    const clave = await C.preguntar('Contraseña (mínimo 8 caracteres, no se muestra): ', { oculto: true });
    const repetida = await C.preguntar('Repite la contraseña: ', { oculto: true });
    if (!nombre) throw new Error('falta el nombre');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new Error('el correo no es válido');
    if (clave.length < 8) throw new Error('la contraseña es demasiado corta');
    if (clave !== repetida) throw new Error('las contraseñas no coinciden');
    const { rowCount } = await cliente.query(
      `INSERT INTO users (email, password_hash, has_password, name, role)
       VALUES ($1, $2, true, $3, 'admin') ON CONFLICT (email) DO NOTHING`,
      [correo, await bcrypt.hash(clave, 10), nombre]
    );
    if (!rowCount) throw new Error('ya existe una cuenta con ese correo');
    console.log(`Administrador creado: ${correo}`);
  } finally { C.dejarDePreguntar(); await cliente.end(); }
}

principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
