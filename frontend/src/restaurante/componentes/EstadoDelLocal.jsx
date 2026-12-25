import { useState } from 'react';
import { miRestaurante } from '../api/restaurante';
import { estadoDe } from '../../compartido/utilidades/estado-restaurante';
import { diaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import Dialogo from '../../compartido/componentes/Dialogo';
import Icono from '../../compartido/componentes/Icono';
import ElegirMinutos from './ElegirMinutos';

/** Si el local recibe pedidos ahora, con la pausa y la cocina ocupada. */
function EstadoDelLocal({ perfil, onCambio }) {
  const [ventana, setVentana] = useState(null); // 'pausa' | 'ocupada'
  const [minutos, setMinutos] = useState('30');
  const [extra, setExtra] = useState('15');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const estado = estadoDe(perfil);

  const hacer = async (accion) => {
    setOcupado(true);
    setError('');
    try {
      onCambio((await accion()).restaurant);
      setVentana(null);
    } catch (err) {
      setError(mensajeDe(err, 'No se pudo guardar'));
    } finally {
      setOcupado(false);
    }
  };
  const abrir = (cual) => { setError(''); setMotivo(''); setMinutos(cual === 'pausa' ? '30' : '60'); setVentana(cual); };

  return (
    <section className="local">
      <span className={`badge badge-lg ${estado.clase}`}>{estado.texto}</span>
      <div className="local-texto">
        <p>{estado.detalle}</p>
        {perfil.paused_until && <p className="form-hint">Motivo: {perfil.pause_reason}. Los pedidos que ya tienes y los programados siguen llegando.</p>}
        {perfil.is_busy && <p className="form-hint">Cocina ocupada: se suman {perfil.busy_minutes} minutos hasta {diaYHora(perfil.busy_until)}</p>}
        {perfil.status === 'suspended' && <p className="form-hint">Un administrador suspendió tu restaurante: no recibes pedidos nuevos. Puedes terminar los que ya aceptaste.</p>}
        {!ventana && error && <p className="field-error" role="alert">{error}</p>}
      </div>
      <div className="panel-acciones">
        {perfil.paused_until
          ? <button className="btn btn-success btn-sm" disabled={ocupado} onClick={() => hacer(miRestaurante.resume)}><Icono nombre="reanudar" /> Volver a recibir pedidos</button>
          : <button className="btn btn-outline btn-sm" onClick={() => abrir('pausa')}><Icono nombre="pausa" /> Pausar pedidos</button>}
        {perfil.is_busy
          ? <button className="btn btn-success btn-sm" disabled={ocupado} onClick={() => hacer(miRestaurante.clearBusy)}><Icono nombre="cocina" /> Cocina normal</button>
          : <button className="btn btn-outline btn-sm" onClick={() => abrir('ocupada')}><Icono nombre="cocina" /> Cocina ocupada</button>}
      </div>

      {ventana === 'pausa' && (
        <Dialogo titulo="Pausar pedidos" confirmar="Pausar" ocupado={ocupado} error={error} onCerrar={() => setVentana(null)} onEnviar={() => hacer(() => miRestaurante.pause(Number(minutos), motivo))}>
          <ElegirMinutos id="pause-minutes" etiqueta="¿Cuánto tiempo?" opciones={[15, 30, 60, 120]} valor={minutos} onCambiar={setMinutos} min={5} max={1440} />
          <div className="form-group">
            <label className="form-label" htmlFor="pause-reason">Motivo *</label>
            <input id="pause-reason" className="form-input" required maxLength={200} placeholder="Ej: Se fue la luz" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <p className="form-hint">Los clientes verán el motivo. Al terminar el tiempo vuelves a recibir pedidos sin hacer nada.</p>
        </Dialogo>
      )}
      {ventana === 'ocupada' && (
        <Dialogo titulo="Cocina ocupada" confirmar="Activar" ocupado={ocupado} error={error} onCerrar={() => setVentana(null)} onEnviar={() => hacer(() => miRestaurante.setBusy(Number(extra), Number(minutos)))}>
          <ElegirMinutos id="busy-extra" etiqueta="Minutos extra por pedido" opciones={[10, 15, 20, 30]} valor={extra} onCambiar={setExtra} min={5} max={120} />
          <ElegirMinutos id="busy-minutes" etiqueta="¿Durante cuánto tiempo?" opciones={[30, 60, 120]} valor={minutos} onCambiar={setMinutos} min={5} max={1440} />
          <p className="form-hint">Sigues recibiendo pedidos. Los minutos extra se suman al tiempo que ve el cliente y al que indiques al aceptar.</p>
        </Dialogo>
      )}
    </section>
  );
}

export default EstadoDelLocal;
