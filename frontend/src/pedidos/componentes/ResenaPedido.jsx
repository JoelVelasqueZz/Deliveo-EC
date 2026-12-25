import { useState } from 'react';
import Estrellas from '../../compartido/componentes/Estrellas';
import Resena from '../../compartido/componentes/Resena';
import { orderService } from '../api/pedidos';
import { mensajeDe } from '../../compartido/utilidades/formato';

/** Calificar un pedido entregado, una sola vez. Después se ve lo que se escribió y la respuesta. */
function ResenaPedido({ order, puedeCalificar, onGuardada }) {
  const [notas, setNotas] = useState({ local: 0, reparto: 0, productos: {} });
  const [comentario, setComentario] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  if (order.status !== 'delivered' || (!order.review && !puedeCalificar)) return null;
  if (order.review) {
    return (
      <div className="section-card card card-elevated">
        <h2 className="section-title">⭐ {puedeCalificar ? 'Tu reseña' : 'Reseña del cliente'}</h2>
        <Resena resena={order.review} restaurante={order.restaurant_name || undefined} />
      </div>
    );
  }

  const productos = [...new Map(order.items.filter((i) => i.product_id).map((i) => [i.product_id, i.product_name]))];
  const enviar = async (e) => {
    e.preventDefault();
    if (!notas.local) { setError('Pon de 1 a 5 estrellas al restaurante'); return; }
    setOcupado(true);
    setError('');
    try {
      await orderService.review(order.id, {
        restaurant_rating: notas.local, courier_rating: notas.reparto || null, comment: comentario || null,
        products: Object.entries(notas.productos).map(([product_id, rating]) => ({ product_id, rating }))
      });
      await onGuardada();
    } catch (err) {
      setError(mensajeDe(err, 'No se pudo guardar tu reseña'));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form className="section-card card card-elevated" onSubmit={enviar}>
      <h2 className="section-title">⭐ ¿Cómo estuvo tu pedido?</h2>
      <Estrellas nombre={order.restaurant_name || 'El restaurante'} valor={notas.local} onCambiar={(local) => setNotas({ ...notas, local })} />
      {order.delivery_person_name && <Estrellas nombre={`Repartidor: ${order.delivery_person_name}`} valor={notas.reparto} onCambiar={(reparto) => setNotas({ ...notas, reparto })} />}
      {productos.map(([id, nombre]) => (
        <Estrellas key={id} nombre={nombre} valor={notas.productos[id] ?? 0} onCambiar={(n) => setNotas({ ...notas, productos: { ...notas.productos, [id]: n } })} />
      ))}
      <label className="form-label" htmlFor="review-comment">Comentario (opcional)</label>
      <textarea id="review-comment" className="form-input" rows="3" maxLength="500" value={comentario} onChange={(e) => setComentario(e.target.value)} />
      <p className="form-hint">Se publica con tu nombre y la inicial de tu apellido. La nota del repartidor solo la ve él o ella.</p>
      {error && <div className="alert alert-error" role="alert"><span>⚠️</span><p>{error}</p></div>}
      <button type="submit" className="btn btn-primary" disabled={ocupado}>{ocupado ? 'Guardando...' : 'Publicar reseña'}</button>
    </form>
  );
}

export default ResenaPedido;
