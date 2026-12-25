/** La D de Deliveo es el talón de una comanda: el borde picado a la izquierda y un plato servido en el centro. */
export function Marca({ tamano = 30 }) {
  return (
    <svg className="marca" viewBox="0 0 32 32" width={tamano} height={tamano} aria-hidden="true" focusable="false">
      <path fill="var(--marca-fondo, var(--mora))" d="M4 3h12.5C24 3 29 8.3 29 16s-5 13-12.5 13H4v-3.1a2.2 2.2 0 0 0 0-4.4v-3.3a2.2 2.2 0 0 0 0-4.4v-3.3a2.2 2.2 0 0 0 0-4.4V3Z" />
      <path fill="var(--maracuya)" d="M12 9.5h4.3c4 0 6.6 2.5 6.6 6.5s-2.6 6.5-6.6 6.5H12v-13Z" />
    </svg>
  );
}

function Logo({ tamano }) {
  return <span className="logo"><Marca tamano={tamano} /><span className="logo-nombre">Deliveo <small>EC</small></span></span>;
}

export default Logo;
