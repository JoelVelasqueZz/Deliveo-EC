import api from './api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

const crear = (base) => ({
  getAll: () => datos(api.get(base)),
  create: (cupon) => datos(api.post(base, cupon)),
  update: (id, campos) => datos(api.patch(`${base}/${id}`, campos))
});

/** Todos: los de la plataforma y los de cada restaurante. */
export const cuponesDeAdministrador = crear('/admin/coupons');
/** El restaurante, los suyos: el servidor sabe cuál es por su cuenta. */
export const cuponesPropios = crear('/restaurant/coupons');
