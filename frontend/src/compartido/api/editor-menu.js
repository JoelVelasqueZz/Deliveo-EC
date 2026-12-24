import api from './api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

/** El administrador edita cualquier menú; con restaurantId, solo el de ese restaurante. */
export const menuDeAdministrador = (restaurantId) => crear('/menu/admin', { restaurant_id: restaurantId });
/** El restaurante edita el suyo: el servidor sabe cuál es por su cuenta. */
export const menuPropio = () => ({
  ...crear('/menu/mine'),
  setProductStock: (id, state) => datos(api.patch(`/menu/mine/products/${id}/stock`, { state })),
  setExtraStock: (id, state) => datos(api.patch(`/menu/mine/extras/${id}/stock`, { state })),
});

const crear = (base, params = {}) => ({
  getCategories: () => datos(api.get(`${base}/categories`, { params })),
  createCategory: (categoria) => datos(api.post(`${base}/categories`, categoria, { params })),
  updateCategory: (id, categoria) => datos(api.put(`${base}/categories/${id}`, categoria, { params })),
  deleteCategory: (id) => datos(api.delete(`${base}/categories/${id}`, { params })),

  getProducts: (filtros = {}) => datos(api.get(`${base}/products`, { params: { ...params, ...filtros } })),
  createProduct: (producto) => datos(api.post(`${base}/products`, producto, { params })),
  updateProduct: (id, producto) => datos(api.put(`${base}/products/${id}`, producto, { params })),
  deleteProduct: (id) => datos(api.delete(`${base}/products/${id}`, { params })),
  toggleProductAvailability: (id) => datos(api.patch(`${base}/products/${id}/availability`, undefined, { params })),

  getProductExtras: (productId) => datos(api.get(`${base}/products/${productId}/extras`, { params })),
  createExtra: (productId, extra) => datos(api.post(`${base}/products/${productId}/extras`, extra, { params })),
  updateExtra: (id, extra) => datos(api.put(`${base}/extras/${id}`, extra, { params })),
  deleteExtra: (id) => datos(api.delete(`${base}/extras/${id}`, { params })),
});
