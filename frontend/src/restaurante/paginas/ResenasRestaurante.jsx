import { useState, useEffect, useCallback } from 'react';
import { miRestaurante } from '../api/restaurante';
import Resena from '../../compartido/componentes/Resena';
import Dialogo from '../../compartido/componentes/Dialogo';
import { mensajeDe } from '../../compartido/utilidades/formato';
import '../../compartido/estilos/paneles.css';

function ResenasRestaurante() {
  const [datos, setDatos] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [respuesta, setRespuesta] = useState(null); // { id, texto }
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setDatos(await miRestaurante.getReviews(pagina));
      setError('');
    } catch (err) {
      setError(mensajeDe(err, 'No se pudieron cargar las reseñas'));
    }
  }, [pagina]);
  useEffect(() => { cargar(); }, [cargar]);

  const responder = async () => {
    setOcupado(true);
    try {
      await miRestaurante.replyReview(respuesta.id, respuesta.texto);
      setRespuesta(null);
      await cargar();
    } catch (err) {
      setRespuesta({ ...respuesta, error: mensajeDe(err, 'No se pudo publicar la respuesta') });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="panel-page">
      <div className="container container-6xl">
        <div className="admin-header">
          <div>
            <h1 className="heading-1">⭐ Reseñas</h1>
            <p className="text-lg text-muted">Lo que opinan tus clientes. Tus respuestas son públicas</p>
          </div>
        </div>
        {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}
        {datos && (
          <section className="panel-card">
            <div className="panel-figures">
              <div className="main"><span>Calificación</span><strong>{datos.summary.total > 0 ? `⭐ ${datos.summary.average.toFixed(1)}` : 'Sin reseñas'}</strong></div>
              <div><span>Reseñas</span><strong>{datos.summary.total}</strong></div>
              <div><span>Sin responder</span><strong>{datos.summary.unanswered}</strong></div>
            </div>
            {datos.reviews.length === 0 && <p className="form-hint">Aquí aparecerán las reseñas de los pedidos entregados.</p>}
            {datos.reviews.map((r) => (
              <Resena key={r.id} resena={r} restaurante="tu restaurante">
                <button className="link-button" onClick={() => setRespuesta({ id: r.id, texto: r.reply ?? '' })}>{r.reply ? 'Cambiar la respuesta' : 'Responder'}</button>
              </Resena>
            ))}
            {datos.pages > 1 && (
              <div className="panel-pages">
                <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>← Más recientes</button>
                <span>Página {pagina} de {datos.pages}</span>
                <button className="btn btn-outline btn-sm" disabled={pagina >= datos.pages} onClick={() => setPagina(pagina + 1)}>Anteriores →</button>
              </div>
            )}
          </section>
        )}
      </div>
      {respuesta && (
        <Dialogo titulo="Responder la reseña" confirmar="Publicar" ocupado={ocupado} error={respuesta.error} onCerrar={() => setRespuesta(null)} onEnviar={responder}>
          <div className="form-group">
            <label className="form-label" htmlFor="reply">Tu respuesta</label>
            <textarea id="reply" className="form-input" rows="4" maxLength="500" required value={respuesta.texto} onChange={(e) => setRespuesta({ ...respuesta, texto: e.target.value })} />
          </div>
        </Dialogo>
      )}
    </div>
  );
}

export default ResenasRestaurante;
