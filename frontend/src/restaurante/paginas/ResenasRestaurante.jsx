import { useState, useEffect, useCallback } from 'react';
import { miRestaurante } from '../api/restaurante';
import Resena from '../../compartido/componentes/Resena';
import Dialogo from '../../compartido/componentes/Dialogo';
import { mensajeDe } from '../../compartido/utilidades/formato';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Vacio } from '../../compartido/componentes/Vacio';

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
      <header className="panel-cabeza">
        <div>
          <h1>Reseñas</h1>
          <p>Lo que opinan tus clientes. Tus respuestas son públicas</p>
        </div>
      </header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {datos && (
        <>
          <dl className="cifras">
            <div><dt>Calificación</dt><dd>{datos.summary.total > 0 ? `${datos.summary.average.toFixed(1)} de 5` : 'Sin reseñas'}</dd></div>
            <div><dt>Reseñas</dt><dd>{datos.summary.total}</dd></div>
            <div className={datos.summary.unanswered > 0 ? 'atencion' : ''}><dt>Sin responder</dt><dd>{datos.summary.unanswered}</dd></div>
          </dl>
          {datos.reviews.length === 0 ? <Vacio icono="estrella" titulo="Todavía no hay reseñas" texto="Aquí aparecerán las de los pedidos entregados." /> : (
            <section className="panel-card">
              {datos.reviews.map((r) => (
                <Resena key={r.id} resena={r} restaurante="tu restaurante">
                  <button className="link-button" onClick={() => setRespuesta({ id: r.id, texto: r.reply ?? '' })}>{r.reply ? 'Cambiar la respuesta' : 'Responder'}</button>
                </Resena>
              ))}
            </section>
          )}
          {datos.pages > 1 && (
          <nav className="paginas" aria-label="Páginas">
            <button className="btn btn-outline btn-sm" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}><Icono nombre="atras" /> Más recientes</button>
            <span>Página {pagina} de {datos.pages}</span>
            <button className="btn btn-outline btn-sm" disabled={pagina >= datos.pages} onClick={() => setPagina(pagina + 1)}>Anteriores <Icono nombre="adelante" /></button>
          </nav>
        )}
        </>
      )}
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
