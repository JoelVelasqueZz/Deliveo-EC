import { diaYHora, hora } from './formato';

export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Cómo se muestra si un restaurante recibe pedidos ahora. */
export const estadoDe = (r) => {
  if (r.status === 'suspended') return { texto: 'Suspendido', clase: 'badge-error', detalle: '' };
  if (!r.is_open) return { texto: 'Cerrado', clase: 'badge-neutral', detalle: r.opens_at ? `Abre ${diaYHora(r.opens_at)}` : 'Sin horario por ahora' };
  if (!r.accepts_orders) return { texto: 'En pausa', clase: 'badge-warning', detalle: r.paused_until ? `Vuelve ${diaYHora(r.paused_until)}` : '' };
  return { texto: 'Abierto', clase: 'badge-success', detalle: r.always_open ? 'Abierto las 24 horas' : `Cierra a las ${hora(r.closes_at)}` };
};
