/** A dónde va cada cuenta al entrar: el restaurante, directo a sus pedidos. */
export const inicioDe = (user) => (user?.role === 'restaurant' ? '/restaurant/orders' : '/menu');
