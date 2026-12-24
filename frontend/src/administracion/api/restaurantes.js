import api from '../../compartido/api/api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

export const restaurantService = {
  getAll: () => datos(api.get('/menu/admin/restaurants')),
  create: (campos) => datos(api.post('/menu/admin/restaurants', campos)),
  update: (id, campos) => datos(api.patch(`/menu/admin/restaurants/${id}`, campos)),
  setStatus: (id, status) => datos(api.patch(`/menu/admin/restaurants/${id}/status`, { status })),

  getAccounts: () => datos(api.get('/users/restaurant-accounts')),
  createAccount: (cuenta) => datos(api.post('/users/restaurant-accounts', cuenta)),
  resendInvitation: (id) => datos(api.post(`/users/restaurant-accounts/${id}/invitation`)),
};
