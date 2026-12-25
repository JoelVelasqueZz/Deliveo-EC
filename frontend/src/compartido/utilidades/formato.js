// Montos y fechas como se muestran en toda la app. Las horas son siempre las de Ecuador.
const ZONA = 'America/Guayaquil';
const con = (opciones) => {
  const formato = new Intl.DateTimeFormat('es-EC', { timeZone: ZONA, ...opciones });
  return (fecha) => (fecha ? formato.format(new Date(fecha)) : '');
};

export const dinero = (valor) => `${Number(valor) < 0 ? '−' : ''}$${Math.abs(Number(valor) || 0).toFixed(2)}`;
export const hora = con({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const fechaCorta = con({ day: 'numeric', month: 'short', year: 'numeric' });
export const diaLargo = con({ weekday: 'long', day: 'numeric', month: 'long' });
const clave = con({ year: 'numeric', month: '2-digit', day: '2-digit' });

/** "hoy", "mañana" o "jueves, 12 de marzo". */
export const dia = (fecha) => {
  const faltan = [0, 1].findIndex((d) => clave(Date.now() + d * 86400000) === clave(fecha));
  return ['hoy', 'mañana'][faltan] ?? diaLargo(fecha);
};
/** "hoy a las 15:30" */
export const diaYHora = (fecha) => (fecha ? `${dia(fecha)} a las ${hora(fecha)}` : '');
export const fechaYHora = (fecha) => (fecha ? `${fechaCorta(fecha)}, ${hora(fecha)}` : '');

/** El día de Ecuador como "2026-12-24", hoy o hace unos días. Es el formato de los campos de fecha y de los reportes. */
export const diaEnEcuador = (haceDias = 0) => new Date(Date.now() - haceDias * 86400000).toLocaleDateString('en-CA', { timeZone: ZONA });

/** El mensaje del servidor, si lo hay. */
export const mensajeDe = (error, porDefecto) => error?.response?.data?.error || porDefecto;
