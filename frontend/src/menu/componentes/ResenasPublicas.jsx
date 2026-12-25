import { useState, useEffect } from 'react';
import Resena from '../../compartido/componentes/Resena';
import { menuService } from '../api/menu';

/** Lo que opinan los clientes de un restaurante. Si las reseñas no responden, el menú se ve igual, sin esta parte. */
function ResenasPublicas({ restaurante }) {
  const [resenas, setResenas] = useState([]);
  const [pagina, setPagina] = useState(1);
  const [paginas, setPaginas] = useState(1);

  useEffect(() => {
    let vigente = true;
    menuService.getReviews(restaurante.id, pagina).then((datos) => {
      if (!vigente) return;
      setResenas((antes) => (pagina === 1 ? datos.reviews : [...antes, ...datos.reviews]));
      setPaginas(datos.pages);
    }).catch((error) => console.error('Error al cargar las reseñas:', error?.message));
    return () => { vigente = false; };
  }, [restaurante.id, pagina]);

  if (resenas.length === 0) return null;
  return (
    <section className="restaurant-reviews">
      <h2 className="heading-3">Reseñas</h2>
      {resenas.map((r) => <Resena key={r.id} resena={r} restaurante={restaurante.name} />)}
      {pagina < paginas && <button className="btn btn-outline" onClick={() => setPagina(pagina + 1)}>Ver más</button>}
    </section>
  );
}

export default ResenasPublicas;
