// Los plazos de un pedido, en minutos.
const MINUTOS_PARA_ACEPTAR = 10; // si el restaurante no responde, se cancela
const MINUTOS_ANTES = 60; // un programado llega al restaurante una hora antes
const MINUTOS_DE_REPARTO = 20; // para la hora estimada: no hay mapa con el que calcularla

const enMinutos = (minutos, desde = Date.now()) => new Date(new Date(desde).getTime() + minutos * 60 * 1000);
/** "viernes 25 de diciembre, 13:30", en la hora de Ecuador que fija configuracion/entorno.js. */
const diaYHora = (fecha) => new Date(fecha).toLocaleString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
const hora = (fecha) => new Date(fecha).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false });

module.exports = { MINUTOS_PARA_ACEPTAR, MINUTOS_ANTES, MINUTOS_DE_REPARTO, enMinutos, diaYHora, hora };
