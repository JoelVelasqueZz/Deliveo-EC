/** El plato entra al carrito: una copia de la foto vuela hasta el icono. No hace esperar a nadie: el carrito ya cambió. */
export const volarAlCarrito = (foto) => {
  const carrito = [...document.querySelectorAll('[data-carrito]')].find((e) => e.getBoundingClientRect().width > 0);
  if (!foto || !carrito || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const de = foto.getBoundingClientRect();
  const a = carrito.getBoundingClientRect();
  const lado = Math.min(de.width, 96);
  const copia = foto.cloneNode(true);
  copia.removeAttribute('alt');
  copia.setAttribute('aria-hidden', 'true');
  Object.assign(copia.style, { position: 'fixed', left: `${de.left + de.width / 2 - lado / 2}px`, top: `${de.top + de.height / 2 - lado / 2}px`, width: `${lado}px`, height: `${lado}px`, borderRadius: '50%', objectFit: 'cover', zIndex: 60, pointerEvents: 'none', margin: 0 });
  document.body.append(copia);
  const x = a.left + a.width / 2 - (de.left + de.width / 2);
  const y = a.top + a.height / 2 - (de.top + de.height / 2);
  copia.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(.18)`, opacity: 0.7 }], { duration: 280, easing: 'cubic-bezier(.5,-.1,.7,.6)' })
    .finished.catch(() => {}).then(() => { copia.remove(); carrito.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' }); });
};
