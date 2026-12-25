import api from '../../compartido/api/api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

// El servidor sabe qué restaurante es por la cuenta: nunca se le envía cuál.
export const miRestaurante = {
  getProfile: () => datos(api.get('/menu/mine/profile')),
  updateProfile: (campos) => datos(api.patch('/menu/mine/profile', campos)),
  updateHours: (hours) => datos(api.put('/menu/mine/hours', { hours })),
  pause: (minutes, reason) => datos(api.post('/menu/mine/pause', { minutes, reason })),
  resume: () => datos(api.delete('/menu/mine/pause')),
  setBusy: (extra_minutes, minutes) => datos(api.post('/menu/mine/busy', { extra_minutes, minutes })),
  clearBusy: () => datos(api.delete('/menu/mine/busy')),

  getOrders: (group, page = 1) => datos(api.get('/restaurant/orders', { params: { group, page } })),
  accept: (id, prep_minutes) => datos(api.post(`/restaurant/orders/${id}/accept`, { prep_minutes })),
  reject: (id, reason) => datos(api.post(`/restaurant/orders/${id}/reject`, { reason })),
  markReady: (id) => datos(api.post(`/restaurant/orders/${id}/ready`)),
  deliver: (id, pin) => datos(api.post(`/restaurant/orders/${id}/deliver`, { pin })),

  getSales: (rango) => datos(api.get('/restaurant/sales', { params: rango })),
  getSettlements: (page = 1) => datos(api.get('/restaurant/settlements', { params: { page } })),
  getSettlement: (id) => datos(api.get(`/restaurant/settlements/${id}`)),

  getReviews: (page = 1) => datos(api.get('/restaurant/reviews', { params: { page } })),
  replyReview: (id, reply) => datos(api.post(`/restaurant/reviews/${id}/reply`, { reply }))
};
