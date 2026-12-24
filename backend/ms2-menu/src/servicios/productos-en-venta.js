// La regla de qué se puede ver y pedir, en un solo sitio.
// Las consultas que la usan nombran p a products, c a categories y r a restaurants.

/** Se ve en el menú: ni retirado, ni de una categoría oculta, ni de un restaurante suspendido. */
const EN_VENTA = "p.is_available = true AND COALESCE(c.is_active, true) AND r.status = 'active'";
/** Se ve, pero hoy ya no hay. */
const AGOTADO = 'COALESCE(p.sold_out_until > NOW(), false)';
const EXTRA_DISPONIBLE = 'e.is_available = true AND COALESCE(e.sold_out_until <= NOW(), true)';

module.exports = { EN_VENTA, AGOTADO, EXTRA_DISPONIBLE };
