import { DIAS } from '../../compartido/utilidades/estado-restaurante';

const SEMANA = [1, 2, 3, 4, 5, 6, 0];
const TODO_EL_DIA = { opens: '00:00', closes: '00:00' };
const todoElDia = (t) => t.opens === t.closes;

/** Hasta dos turnos por día. "hours" es [{ day_of_week, opens, closes }]. */
function EditorHorario({ hours, onCambiar }) {
  const de = (dia) => hours.filter((h) => h.day_of_week === dia);
  const poner = (dia, turnos) => onCambiar([...hours.filter((h) => h.day_of_week !== dia), ...turnos.map((t) => ({ day_of_week: dia, opens: t.opens, closes: t.closes }))]);
  const cambiar = (dia, i, campo, valor) => poner(dia, de(dia).map((t, j) => (i === j ? { ...t, [campo]: valor } : t)));
  const copiar = (dia) => onCambiar(SEMANA.flatMap((d) => de(dia).map((t) => ({ ...t, day_of_week: d }))));

  return (
    <div className="hours-editor">
      {SEMANA.map((dia) => {
        const turnos = de(dia);
        const siempre = turnos.length === 1 && todoElDia(turnos[0]);
        return (
          <div key={dia} className="hours-day">
            <strong>{DIAS[dia]}</strong>
            <select className="form-input" aria-label={`Horario del ${DIAS[dia]}`} value={turnos.length === 0 ? 'closed' : siempre ? 'always' : 'hours'}
              onChange={(e) => poner(dia, { closed: [], always: [TODO_EL_DIA], hours: [{ opens: '09:00', closes: '21:00' }] }[e.target.value])}>
              <option value="closed">Cerrado</option>
              <option value="hours">Con horario</option>
              <option value="always">24 horas</option>
            </select>
            <div className="hours-shifts">
              {!siempre && turnos.map((t, i) => (
                <span key={i} className="hours-shift">
                  <input type="time" className="form-input" required value={t.opens} aria-label="Abre" onChange={(e) => cambiar(dia, i, 'opens', e.target.value)} />
                  a
                  <input type="time" className="form-input" required value={t.closes} aria-label="Cierra" onChange={(e) => cambiar(dia, i, 'closes', e.target.value)} />
                  {turnos.length > 1 && <button type="button" className="link-button" onClick={() => poner(dia, turnos.filter((_, j) => j !== i))}>Quitar</button>}
                  {t.closes < t.opens && <small>del día siguiente</small>}
                </span>
              ))}
            </div>
            <span className="hours-actions">
              {!siempre && turnos.length === 1 && <button type="button" className="link-button" onClick={() => poner(dia, [...turnos, { opens: '18:00', closes: '22:00' }])}>+ Otro turno</button>}
              <button type="button" className="link-button" onClick={() => copiar(dia)}>Copiar a todos</button>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default EditorHorario;
