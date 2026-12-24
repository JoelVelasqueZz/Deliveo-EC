// Los nombres y teléfonos están en ms1-autenticacion. Aquí se piden todos los de una respuesta de una vez.
const { pedir } = require('./interno');

/** Map de id a { id, name, email, phone }. Una cuenta eliminada no aparece. */
const buscarUsuarios = async (ids) => {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (unicos.length === 0) return new Map();
  const { usuarios } = await pedir('auth', '/usuarios/lote', { metodo: 'POST', cuerpo: { ids: unicos } });
  return new Map(usuarios.map((u) => [u.id, u]));
};

/**
 * Añade a cada pedido los datos de una persona, con los nombres que espera el frontend.
 * @param campos por ejemplo { user_id: { customer_name: 'name' } }
 */
const conPersonas = async (pedidos, campos) => {
  const usuarios = await buscarUsuarios(pedidos.flatMap((p) => Object.keys(campos).map((columna) => p[columna])));
  return pedidos.map((pedido) => {
    const extra = {};
    for (const [columna, salida] of Object.entries(campos)) {
      const usuario = usuarios.get(pedido[columna]);
      for (const [campo, dato] of Object.entries(salida)) extra[campo] = usuario?.[dato] ?? null;
    }
    return { ...pedido, ...extra };
  });
};

module.exports = { buscarUsuarios, conPersonas };
