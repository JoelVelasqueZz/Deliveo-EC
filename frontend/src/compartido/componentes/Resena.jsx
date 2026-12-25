import Estrellas from './Estrellas';
import { fechaCorta } from '../utilidades/formato';

/** Una reseña ya escrita. "children" son las acciones, si las hay. */
function Resena({ resena: r, restaurante = 'el restaurante', children }) {
  return (
    <article className="review">
      <div className="review-head">
        <Estrellas valor={r.restaurant_rating} />
        {r.customer_name && <strong>{r.customer_name}</strong>}
        <small className="form-hint">{fechaCorta(r.created_at)}</small>
      </div>
      {r.comment && <p>{r.comment}</p>}
      {r.products.length > 0 && <p className="review-products">{r.products.map((p) => <span key={p.product_id}>{p.name} <Estrellas valor={p.rating} /></span>)}</p>}
      {r.courier_rating && <p className="review-products"><span>Repartidor <Estrellas valor={r.courier_rating} /></span></p>}
      {r.reply && <div className="review-reply"><strong>Respuesta de {restaurante}</strong><p>{r.reply}</p></div>}
      {children}
    </article>
  );
}

export default Resena;
