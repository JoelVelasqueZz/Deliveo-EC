import api from '../../compartido/api/api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

export const menuService = {
  getRestaurants: (filtros = {}) => datos(api.get('/menu/restaurants', { params: filtros })),
  getRestaurant: (id) => datos(api.get(`/menu/restaurants/${id}`)),
  // Días y horas en que se puede programar un pedido
  getSchedule: (id) => datos(api.get(`/menu/restaurants/${id}/schedule`)),
  getProductById: (id) => datos(api.get(`/menu/products/${id}`)),
};
