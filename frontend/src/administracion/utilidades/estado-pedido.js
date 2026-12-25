import { ESTADOS } from '../../pedidos/utilidades/estado-pedido';

export const STATUS_LABELS = Object.fromEntries(Object.entries(ESTADOS).map(([estado, { texto }]) => [estado, texto]));

export { diaEnEcuador as localDate } from '../../compartido/utilidades/formato';
