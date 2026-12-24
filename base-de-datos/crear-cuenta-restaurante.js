// Uso:  node base-de-datos/crear-cuenta-restaurante.js          -> la cuenta de un restaurante
//       node base-de-datos/crear-cuenta-restaurante.js --demo   -> cuentas para probar los cuatro roles
// Pregunta la contraseña sin mostrarla. Cada restaurante tiene una sola cuenta.
// Las cuentas de --demo usan correos .example, que no existen: nunca se les envía nada.
const path = require('path');
const C = require('./comun');
const bcrypt = require(path.join(C.RAIZ, 'backend/ms1-autenticacion/node_modules/bcrypt'));

const enCorreo = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const preguntarClave = async () => {
  const clave = await C.preguntar('Contraseña (mínimo 8 caracteres, no se muestra): ', { oculto: true });
  const repetida = await C.preguntar('Repite la contraseña: ', { oculto: true });
  if (clave.length < 8) throw new Error('la contraseña es demasiado corta');
  if (clave !== repetida) throw new Error('las contraseñas no coinciden');
  return bcrypt.hash(clave, 10);
};

/** Devuelve si la creó: no cambia una cuenta que ya existe. */
const crear = async (cliente, { correo, nombre, rol, restaurante = null, hash }) => (await cliente.query(
  `INSERT INTO users (email, password_hash, has_password, name, role, restaurant_id)
   VALUES ($1, $2, true, $3, $4, $5) ON CONFLICT DO NOTHING`, [correo, hash, nombre, rol, restaurante])).rowCount > 0;

async function unaCuenta(cliente, restaurantes) {
  const { rows } = await cliente.query('SELECT restaurant_id, email FROM users WHERE restaurant_id IS NOT NULL');
  const cuentaDe = (r) => rows.find((u) => u.restaurant_id === r.id)?.email;
  restaurantes.forEach((r, i) => console.log(`  ${i + 1}. ${r.name}${cuentaDe(r) ? ` (ya tiene cuenta: ${cuentaDe(r)})` : ''}`));
  const restaurante = restaurantes[Number(await C.preguntar('Número del restaurante: ')) - 1];
  if (!restaurante) throw new Error('ese número no está en la lista');
  if (cuentaDe(restaurante)) throw new Error('ese restaurante ya tiene cuenta. Para cambiar su contraseña usa "Olvidé mi contraseña"');
  const correo = (await C.preguntar('Correo: ')).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new Error('el correo no es válido');
  const hash = await preguntarClave();
  if (!await crear(cliente, { correo, nombre: restaurante.name, rol: 'restaurant', restaurante: restaurante.id, hash })) throw new Error('ya existe una cuenta con ese correo');
  console.log(`Cuenta creada: ${correo} lleva ${restaurante.name}`);
}

async function cuentasDeDemostracion(cliente, restaurantes) {
  console.log('Se creará una cuenta por rol y una por restaurante, todas con la contraseña que escribas.');
  const hash = await preguntarClave();
  const cuentas = [
    { correo: 'cliente@deliveo.example', nombre: 'Clara Cliente', rol: 'customer' },
    { correo: 'repartidor@deliveo.example', nombre: 'Rene Repartidor', rol: 'delivery' },
    { correo: 'admin@deliveo.example', nombre: 'Ada Administradora', rol: 'admin' },
    ...restaurantes.map((r) => ({ correo: `${enCorreo(r.name)}@deliveo.example`, nombre: r.name, rol: 'restaurant', restaurante: r.id })),
  ];
  const resumen = [];
  for (const c of cuentas) resumen.push({ correo: c.correo, rol: c.rol, resultado: await crear(cliente, { ...c, hash }) ? 'creada' : 'ya existía, o su restaurante ya tiene cuenta' });
  console.table(resumen);
}

async function principal() {
  const menu = await C.conectar(C.urlDeParte('menu'), { soloLectura: true });
  const cliente = await C.conectar(C.urlDeParte('autenticacion'));
  try {
    const { rows } = await menu.query('SELECT id, name FROM restaurants ORDER BY created_at, name');
    if (rows.length === 0) throw new Error('no hay restaurantes. Pon los de ejemplo con base-de-datos/ejemplo.js');
    await (process.argv.includes('--demo') ? cuentasDeDemostracion : unaCuenta)(cliente, rows);
  } finally { C.dejarDePreguntar(); await Promise.all([menu.end(), cliente.end()]); }
}

principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
