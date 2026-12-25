import { useState, useEffect } from 'react';
import { menuService } from '../../menu/api/menu';
import { dia, hora } from '../../compartido/utilidades/formato';
import Opciones from './Opciones';

/** Ahora o a una hora de los próximos 7 días. Las horas las da el servidor, según el horario del restaurante. */
function CuandoLlega({ restaurantId, valor, onCambiar, minutos, motivo, retiro }) {
  const [dias, setDias] = useState(null);
  const [elegido, setElegido] = useState('');

  useEffect(() => {
    let vigente = true;
    menuService.getSchedule(restaurantId)
      .then((data) => { if (vigente) setDias(data.days); })
      .catch((err) => { console.error('Error al cargar las horas:', err?.message); if (vigente) setDias([]); });
    return () => { vigente = false; };
  }, [restaurantId]);

  const horas = dias?.find((d) => d.date === elegido)?.times ?? [];
  const elegirDia = (fecha) => {
    setElegido(fecha);
    onCambiar(dias.find((d) => d.date === fecha).times[0]);
  };
  const cambiar = (modo) => {
    if (modo === 'now') { setElegido(''); onCambiar(null); } else elegirDia(dias[0].date);
  };

  return (
    <>
      <Opciones nombre="when" etiqueta="Cuándo" valor={valor ? 'later' : 'now'} onCambiar={cambiar} opciones={[
        { valor: 'now', icono: 'reloj', nombre: 'Lo antes posible', detalle: !valor && motivo ? motivo : minutos && !valor ? `Unos ${minutos} minutos${retiro ? ' para retirarlo' : ''}` : 'En cuanto esté listo' },
        { valor: 'later', icono: 'calendario', nombre: 'Programar', detalle: dias?.length === 0 ? 'No hay horas disponibles' : 'Hasta 7 días antes', desactivada: !dias?.length }
      ]} />
      {valor && (
        <div className="form-row pagar-hora">
          <div className="form-group">
            <label className="form-label" htmlFor="schedule-day">Día</label>
            <select id="schedule-day" className="form-input" value={elegido} onChange={(e) => elegirDia(e.target.value)}>
              {dias.map((d) => <option key={d.date} value={d.date}>{dia(d.times[0])}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="schedule-time">Hora</label>
            <select id="schedule-time" className="form-input" value={valor} onChange={(e) => onCambiar(e.target.value)}>
              {horas.map((h) => <option key={h} value={h}>{hora(h)}</option>)}
            </select>
          </div>
        </div>
      )}
    </>
  );
}

export default CuandoLlega;
