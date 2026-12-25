import { ESTADOS } from '../../pedidos/utilidades/estado-pedido';

export const STATUS_LABELS = Object.fromEntries(Object.entries(ESTADOS).map(([estado, { texto }]) => [estado, texto]));

// Fecha AAAA-MM-DD de Ecuador (toISOString daría la de Londres)
export const localDate = (daysAgo = 0) => new Date(Date.now() - daysAgo * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
