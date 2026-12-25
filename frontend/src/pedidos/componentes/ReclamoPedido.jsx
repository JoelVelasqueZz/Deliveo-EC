import { useState } from 'react';
import { Link } from 'react-router-dom';
import Dialogo from '../../compartido/componentes/Dialogo';
import FotoPrivada from '../../compartido/componentes/FotoPrivada';
import Icono from '../../compartido/componentes/Icono';
import { orderService } from '../api/pedidos';
import { PROBLEMAS, RECLAMO, HORAS_PARA_RECLAMAR } from '../utilidades/reclamo';
import { dinero, fechaCorta, fechaYHora, mensajeDe } from '../../compartido/utilidades/formato';

const MAXIMO = 5 * 1024 * 1024;

/** "Faltó algo o vino mal": reportarlo hasta 48 horas después de la entrega y ver en qué quedó. */
function ReclamoPedido({ order, puedeReclamar, onCambio }) {
  const [abierto, setAbierto] = useState(false);
  const [campos, setCampos] = useState({ type: 'missing', description: '' });
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const limite = order.delivered_at && new Date(new Date(order.delivered_at).getTime() + HORAS_PARA_RECLAMAR * 3600000);
  const r = order.issue;
  if (order.status !== 'delivered' || (!r && !(puedeReclamar && limite > Date.now()))) return null;

  const elegirFoto = (archivo) => {
    const malo = archivo && (!['image/jpeg', 'image/png'].includes(archivo.type) ? 'La foto debe ser JPG o PNG' : archivo.size > MAXIMO && 'La foto no debe superar los 5 MB');
    setError(malo || '');
    setFoto(malo ? null : archivo ?? null);
  };
  const enviar = async () => {
    setOcupado(true);
    setError('');
    try {
      if (!r) await orderService.reportIssue(order.id, campos);
      if (foto) await orderService.uploadIssuePhoto(order.id, foto);
      setAbierto(false);
    } catch (err) {
      // Si el reclamo entró y solo falló la foto, la ventana sigue abierta para volver a intentarlo
      setError(mensajeDe(err, 'No se pudo enviar. Inténtalo de nuevo'));
    } finally {
      setOcupado(false);
      await onCambio();
    }
  };

  return (
    <section className="caja">
      <h2>{r ? 'Reclamo' : '¿Faltó algo o vino mal?'}</h2>
      {r ? (
        <>
          <p><span className={`badge ${RECLAMO[r.status].clase}`}>{RECLAMO[r.status].texto}</span> <strong>{PROBLEMAS[r.type]}</strong> <small className="form-hint">{fechaYHora(r.created_at)}</small></p>
          <p className="reclamo-texto">{r.description}</p>
          {r.has_photo && <FotoPrivada leer={() => orderService.getIssuePhoto(order.id)} texto="Foto del reclamo" />}
          {r.resolution && <div className="review-reply"><strong>Respuesta</strong><p>{r.resolution}</p></div>}
          {r.coupon_code && (
            <div className="alert alert-success"><Icono nombre="regalo" /><p>Cupón <strong>{r.coupon_code}</strong> de {dinero(r.coupon_amount)}, solo para {puedeReclamar ? 'ti' : 'este cliente'}, hasta el {fechaCorta(r.coupon_valid_until)}. {puedeReclamar && <Link to="/promociones">Ver mis promociones</Link>}</p></div>
          )}
          {puedeReclamar && r.status === 'open' && !r.has_photo && <button className="btn btn-outline btn-sm" onClick={() => { setError(''); setAbierto(true); }}><Icono nombre="camara" /> Añadir una foto</button>}
        </>
      ) : (
        <>
          <p className="form-hint">Cuéntanos hasta el {fechaYHora(limite)}. Si procede, te compensamos con un cupón.</p>
          <button className="btn btn-outline" onClick={() => setAbierto(true)}>Reportar un problema</button>
        </>
      )}
      {abierto && (
        <Dialogo titulo={r ? 'Añadir una foto' : 'Reportar un problema'} confirmar="Enviar" ocupado={ocupado} desactivado={Boolean(r) && !foto} error={error} onEnviar={enviar} onCerrar={() => setAbierto(false)}>
          {!r && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="issue-type">¿Qué pasó?</label>
                <select id="issue-type" className="form-input" value={campos.type} onChange={(e) => setCampos({ ...campos, type: e.target.value })}>
                  {Object.entries(PROBLEMAS).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="issue-description">Cuéntanos *</label>
                <textarea id="issue-description" className="form-input" rows="4" maxLength="1000" required value={campos.description} onChange={(e) => setCampos({ ...campos, description: e.target.value })} />
              </div>
            </>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="issue-photo">Foto {r ? '' : '(opcional)'}</label>
            <input id="issue-photo" type="file" accept="image/jpeg,image/png" className="form-input" onChange={(e) => elegirFoto(e.target.files[0])} />
          </div>
        </Dialogo>
      )}
    </section>
  );
}

export default ReclamoPedido;
