import { useEffect, useId, useRef } from 'react';
import Icono from './Icono';

// Dónde se tocó por última vez: las ventanas salen de ahí
const toque = { x: null, y: null };
document.addEventListener('pointerdown', (e) => { toque.x = e.clientX; toque.y = e.clientY; }, true);

/**
 * La base de todas las ventanas. Usa <dialog>: el navegador se encarga de Escape, del fondo y de que el teclado no salga de ella.
 * "como" es la etiqueta del contenido (form o div). Sin título visible hace falta "etiqueta".
 */
function Ventana({ titulo, etiqueta, ancho = 'normal', como = 'div', pie, onCerrar, onSubmit, children, className = '' }) {
  const Contenido = como;
  const ref = useRef(null);
  const id = useId();

  useEffect(() => {
    const ventana = ref.current;
    const antes = document.activeElement;
    if (toque.x !== null) {
      ventana.style.setProperty('--desde-x', `${Math.round((toque.x - innerWidth / 2) * 0.25)}px`);
      ventana.style.setProperty('--desde-y', `${Math.round((toque.y - innerHeight / 2) * 0.25)}px`);
    }
    if (!ventana.open) ventana.showModal();
    return () => { ventana.close(); antes?.focus?.(); };
  }, []);

  return (
    <dialog ref={ref} className={`ventana ventana-${ancho} ${className}`} aria-label={titulo ? undefined : etiqueta} aria-labelledby={titulo ? id : undefined}
      onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onCerrar(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onCerrar(); }}>
      <Contenido className="ventana-caja" onSubmit={onSubmit}>
        {titulo && (
          <header className="ventana-cabeza">
            <h2 id={id}>{titulo}</h2>
            <button type="button" className="btn-icon" onClick={onCerrar} aria-label="Cerrar"><Icono nombre="cerrar" /></button>
          </header>
        )}
        <div className="ventana-cuerpo">{children}</div>
        {pie && <footer className="ventana-pie">{pie}</footer>}
      </Contenido>
    </dialog>
  );
}

export default Ventana;
