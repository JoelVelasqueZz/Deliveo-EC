// Cuándo abre un restaurante, si puede recibir un pedido ahora y para qué horas se puede programar.
// Son cálculos sin base de datos: reciben los turnos de restaurant_hours y la hora actual.
// Usan la hora local del proceso, que configuracion/entorno.js fija en la de Ecuador.
const MINUTO = 60 * 1000;
const DIA = 24 * 60 * MINUTO;
// Un pedido programado llega al restaurante una hora antes. Por eso se puede pedir desde una hora
// después de abrir, y con una hora de antelación: nunca le llega con el local cerrado.
const ANTELACION = 60 * MINUTO;
const DIAS_MAXIMO = 7;

const enMinutos = (hora) => { const [h, m] = String(hora).split(':').map(Number); return h * 60 + m; };

/** Los turnos de los próximos días como instantes, en orden. Los que se tocan se unen: abrir 24 horas es un solo turno. */
const turnosEntre = (horas, ahora) => {
  const lista = [];
  for (let i = -2; i <= DIAS_MAXIMO + 2; i++) {
    const dia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i);
    for (const { day_of_week, opens, closes } of horas) {
      if (day_of_week !== dia.getDay()) continue;
      const abre = enMinutos(opens);
      const cierra = enMinutos(closes) + (enMinutos(closes) <= abre ? 24 * 60 : 0);
      lista.push({ inicio: dia.getTime() + abre * MINUTO, fin: dia.getTime() + cierra * MINUTO });
    }
  }
  lista.sort((a, b) => a.inicio - b.inicio);
  return lista.reduce((unidos, turno) => {
    const ultimo = unidos[unidos.length - 1];
    if (ultimo && turno.inicio <= ultimo.fin) ultimo.fin = Math.max(ultimo.fin, turno.fin);
    else unidos.push({ ...turno });
    return unidos;
  }, []);
};
const turnoDe = (turnos, instante) => turnos.find((t) => instante >= t.inicio && instante < t.fin);
const sinCerrar = (turno) => turno.fin - turno.inicio > DIA;

const pausadoHasta = ({ paused_until }, ahora) => (paused_until && new Date(paused_until) > ahora ? new Date(paused_until) : null);

/** Si está abierto y si acepta un pedido inmediato. "motivo" dice por qué no. */
const estadoActual = (restaurante, horas, ahora = new Date()) => {
  const turnos = turnosEntre(horas, ahora);
  const turno = turnoDe(turnos, ahora.getTime());
  const siguiente = turnos.find((t) => t.inicio > ahora.getTime());
  const pausa = pausadoHasta(restaurante, ahora);
  let motivo = null;
  if (restaurante.status !== 'active') motivo = 'Este restaurante no está disponible en este momento';
  else if (!turno) motivo = 'El restaurante está cerrado ahora';
  else if (pausa) motivo = `El restaurante pausó los pedidos${restaurante.pause_reason ? `: ${restaurante.pause_reason}` : ''}`;
  return {
    is_open: Boolean(turno),
    accepts_orders: !motivo,
    reason: motivo,
    always_open: Boolean(turno && sinCerrar(turno)),
    closes_at: turno && !sinCerrar(turno) ? new Date(turno.fin) : null,
    opens_at: !turno && siguiente ? new Date(siguiente.inicio) : null,
    paused_until: pausa
  };
};

/** Por qué no se puede programar un pedido para esa hora, o null si se puede. */
const motivoSinProgramar = (restaurante, horas, cuando, ahora = new Date()) => {
  const instante = new Date(cuando).getTime();
  if (Number.isNaN(instante)) return 'La hora elegida no es válida';
  if (restaurante.status !== 'active') return 'Este restaurante no está disponible en este momento';
  if (instante < ahora.getTime() + ANTELACION) return 'Programa el pedido con al menos una hora de antelación';
  if (instante > ahora.getTime() + DIAS_MAXIMO * DIA) return `Solo se puede programar hasta ${DIAS_MAXIMO} días antes`;
  // La hora de cierre también vale: por eso no se usa turnoDe
  const turno = turnosEntre(horas, ahora).find((t) => instante >= t.inicio + ANTELACION && instante <= t.fin);
  if (!turno) return 'El restaurante no recibe pedidos a esa hora. Elige desde una hora después de abrir y hasta el cierre';
  const pausa = pausadoHasta(restaurante, ahora);
  if (pausa && instante < pausa.getTime()) return 'El restaurante pausó los pedidos hasta después de esa hora';
  return null;
};

/** Si a esa hora el local está abierto. Lo usa pedidos antes de mandarle un programado. */
const abiertoA = (horas, cuando, ahora = new Date()) => {
  const instante = new Date(cuando).getTime();
  return turnosEntre(horas, ahora).some((t) => instante >= t.inicio && instante <= t.fin);
};

const fechaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Las horas que se ofrecen al programar, cada 30 minutos y agrupadas por día. */
const horasParaProgramar = (restaurante, horas, ahora = new Date()) => {
  const CADA = 30 * MINUTO;
  const MARGEN = 15 * MINUTO; // para que la hora siga siendo válida mientras se termina de pedir
  const porDia = new Map();
  const primera = Math.ceil((ahora.getTime() + ANTELACION + MARGEN) / CADA) * CADA;
  for (let t = primera; t <= ahora.getTime() + DIAS_MAXIMO * DIA; t += CADA) {
    if (motivoSinProgramar(restaurante, horas, t, ahora)) continue;
    const dia = fechaLocal(new Date(t));
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia).push(new Date(t));
  }
  return [...porDia].map(([date, times]) => ({ date, times }));
};

/** Hasta cuándo dura "agotado por hoy": la siguiente apertura, o la medianoche si el local no cierra. */
const finDeHoy = (horas, ahora = new Date()) => {
  const medianoche = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
  const turnos = turnosEntre(horas, ahora);
  const turno = turnoDe(turnos, ahora.getTime());
  if (turno && sinCerrar(turno)) return medianoche;
  const siguientes = turnos.filter((t) => t.inicio > ahora.getTime());
  // Si está cerrado, la siguiente apertura es el día para el que se agotó: vuelve en la de después
  const vuelve = siguientes[turno ? 0 : 1];
  return vuelve && !sinCerrar(vuelve) ? new Date(vuelve.inicio) : medianoche;
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Por qué un horario no se puede guardar, o null. */
const revisarHorario = (horas) => {
  if (!Array.isArray(horas) || horas.length > 14) return 'El horario no es válido';
  for (const h of horas) {
    if (!h || !Number.isInteger(h.day_of_week) || h.day_of_week < 0 || h.day_of_week > 6 || !HORA.test(h.opens) || !HORA.test(h.closes)) return 'El horario no es válido';
  }
  for (let dia = 0; dia < 7; dia++) if (horas.filter((h) => h.day_of_week === dia).length > 2) return 'Cada día admite dos turnos como máximo';
  // Se comparan como minutos de la semana, contando los que pasan de medianoche
  const SEMANA = 7 * 24 * 60;
  const turnos = horas.map((h) => {
    const inicio = h.day_of_week * 1440 + enMinutos(h.opens);
    return { inicio, fin: inicio + ((enMinutos(h.closes) - enMinutos(h.opens) + 1440) % 1440 || 1440) };
  });
  for (const [i, a] of turnos.entries()) {
    for (const b of turnos.slice(i + 1)) {
      for (const salto of [-SEMANA, 0, SEMANA]) if (a.inicio < b.fin + salto && b.inicio + salto < a.fin) return 'Hay turnos que se cruzan';
    }
  }
  return null;
};

module.exports = { estadoActual, motivoSinProgramar, abiertoA, horasParaProgramar, finDeHoy, revisarHorario };
