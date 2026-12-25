/** A dónde va cada cuenta al entrar: el restaurante, directo a sus pedidos. */
export const inicioDe = (user) => (user?.role === 'restaurant' ? '/restaurant/orders' : '/menu');

/** El panel de cada rol de trabajo, para volver a él desde la parte del cliente. */
export const panelDe = (user) => ({ admin: '/admin/dashboard', restaurant: '/restaurant/orders', delivery: '/delivery/available-orders' }[user?.role] ?? null);

/** Si la página se ve dentro del panel de trabajo o con la cabecera del cliente. */
export const enPanel = (user, ruta) => Boolean(panelDe(user)) && /^\/(admin|restaurant|delivery|profile|notifications|orders\/.)/.test(ruta) && !ruta.startsWith('/restaurants');

export const NOMBRE_ROL = { admin: 'Administrador', restaurant: 'Restaurante', delivery: 'Repartidor', customer: 'Cliente' };
