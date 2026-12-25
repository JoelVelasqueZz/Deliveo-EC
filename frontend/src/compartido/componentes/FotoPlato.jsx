import { useState } from 'react';

// El dibujo que reemplaza a una foto: [palabras, fondo, trazos de color]. Cada tipo de comida tiene su color.
const DIBUJOS = [
  [/hamburg|burger/, '#FFE3A3', <><path d="M34 52a26 20 0 0 1 52 0z" fill="#D98A34" /><path d="M31 55h58v6H31z" fill="#6FA35B" /><path d="M33 62h54v9H33z" fill="#6E3421" /><path d="M31 61h44l-8 7z" fill="#FFC02E" /><path d="M34 73h52v5a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8z" fill="#D98A34" /></>],
  [/pizza|pepperoni|margarita|hawaiana/, '#F8D9C8', <><circle cx="60" cy="60" r="29" fill="#D98A34" /><circle cx="60" cy="60" r="24" fill="#FFD169" /><g fill="#B5392B"><circle cx="51" cy="51" r="5" /><circle cx="69" cy="54" r="5" /><circle cx="58" cy="70" r="5" /><circle cx="73" cy="70" r="4" /></g></>],
  [/pollo|alita|nugget|wrap/, '#FFE3A3', <><path d="M40 72c-4-16 8-33 26-31 15 2 20 18 12 28-8 10-25 13-38 3z" fill="#C9772B" /><path d="m45 70-12 12m-1-6 7 7" stroke="#FFF6E5" strokeWidth="7" strokeLinecap="round" /></>],
  [/papa|snack|aros|nacho/, '#FFE3A3', <><path d="M44 36h6v28h-6zM54 32h6v30h-6zM64 34h6v28h-6zM73 39h6v24h-6z" fill="#F2B233" /><path d="M38 54h44l-5 34H43z" fill="#6E1538" /></>],
  [/t[eé] |jugo|limonada|gaseosa|cola|agua|batido|bebida|smoothie/, '#DCEBEA', <><path d="M44 34h32l-4 54H48z" fill="#fff" /><path d="M45.3 50h29.4L72 86H48z" fill="#E88F3C" /><path d="m64 24-6 40" stroke="#6E1538" strokeWidth="4" strokeLinecap="round" /></>],
  [/caf[eé]|capuchino|chocolate caliente/, '#EADFD8', <><path d="M38 46h40v20a16 16 0 0 1-16 16h-8a16 16 0 0 1-16-16z" fill="#fff" /><ellipse cx="58" cy="47" rx="17" ry="5" fill="#7A4A2B" /><path d="M78 52h5a7 7 0 0 1 0 14h-5" stroke="#fff" strokeWidth="5" fill="none" /></>],
  [/ceviche|camar|marin|pescado|encebollado|marisc/, '#DCEBEA', <><path d="M32 56h56a28 28 0 0 1-56 0z" fill="#fff" /><path d="M44 54a9 9 0 1 1 14-3M62 55a8 8 0 1 1 13-3" stroke="#EE8A6B" strokeWidth="6" fill="none" strokeLinecap="round" /><path d="M56 40c4-4 9-4 12-2" stroke="#8B3A62" strokeWidth="3" fill="none" strokeLinecap="round" /></>],
  [/ensalada|bowl|vegetal|verde|saludable|quinoa/, '#DDEBDD', <><path d="M34 54c0-12 10-18 18-14 4-8 18-7 20 1 9-1 15 5 14 13z" fill="#5E9B57" /><circle cx="50" cy="50" r="5" fill="#C8412F" /><circle cx="70" cy="49" r="5" fill="#C8412F" /><path d="M31 55h58a29 29 0 0 1-58 0z" fill="#fff" /></>],
  [/torta|leches|waffle|postre|helado|brownie|dulce|pastel/, '#F6DDE6', <><path d="m34 60 42-16 10 14v8H34z" fill="#8C4A2F" /><path d="M34 66h52v6H34z" fill="#FBEFE2" /><path d="M34 72h52v11H34z" fill="#8C4A2F" /><circle cx="72" cy="42" r="5" fill="#B5232F" /></>],
  [/arroz|chaulaf|tallar|wok|rollito|want|asi[aá]tic|sopa|pasta/, '#FBE0D3', <><path d="M34 52c4-12 14-13 18-9 5-7 16-6 18 1 8-3 15 1 16 8z" fill="#F2C766" /><path d="M31 54h58a29 29 0 0 1-58 0z" fill="#8E2A3E" /><path d="M66 46 92 26M71 48l25-17" stroke="#7A4A2B" strokeWidth="3" strokeLinecap="round" /></>],
];
const PLATO = <><circle cx="60" cy="60" r="33" fill="#fff" /><circle cx="60" cy="60" r="22" fill="none" stroke="#D9CDD3" strokeWidth="2" /></>;

/** La foto de un plato o la portada de un local. Sin foto, o si no carga, un dibujo del color de su tipo de comida. */
function FotoPlato({ src, nombre, tipo = '', className = '', alt }) {
  const [rota, setRota] = useState(null);
  if (src && rota !== src) return <img src={src} alt={alt ?? nombre} className={`foto ${className}`} loading="lazy" onError={() => setRota(src)} />;
  const busca = (texto) => DIBUJOS.find(([palabras]) => palabras.test((texto ?? '').toLowerCase()));
  const [, fondo, dibujo] = busca(nombre) ?? busca(tipo) ?? [null, '#F0E8EC', PLATO];
  return (
    <svg className={`foto foto-dibujo ${className}`} viewBox="0 0 120 120" preserveAspectRatio="xMidYMid meet" style={{ background: fondo }} role="img" aria-label={alt ?? nombre}>
      <ellipse cx="62" cy="90" rx="34" ry="4" fill="#2A0F1B" opacity=".12" />
      {dibujo}
    </svg>
  );
}

export default FotoPlato;
