// Uso:  node base-de-datos/poner-fotos.js              -> pone su foto a los platos de esta lista que no tengan
//       node base-de-datos/poner-fotos.js --deshacer   -> se la quita y vuelve el dibujo
// Busca cada plato por restaurante y nombre. Si ya le pusiste otra foto, la respeta. Se puede repetir.
const C = require('./comun');

const FOTOS = [
  ['Palillo Cometa', 'Arroz con verduras al wok', '/imagenes/productos/arroz-verduras.webp'],
  ['Palillo Cometa', 'Té frío de jazmín', '/imagenes/productos/te-jazmin.webp'],
  ['Brote Contento', 'Ensalada de la huerta', '/imagenes/productos/ensalada-huerta.webp'],
  ['Brote Contento', 'Ensalada tibia de vegetales', '/imagenes/productos/ensalada-tibia.webp'],
  ['Dulce Trasnoche', 'Café pasado', '/imagenes/productos/cafe-pasado.webp'],
  ['Dulce Trasnoche', 'Capuchino', '/imagenes/productos/capuchino.webp'],
];

async function principal() {
  const deshacer = process.argv.includes('--deshacer');
  const columnas = [0, 1, 2].map((i) => FOTOS.map((foto) => foto[i]));
  const cliente = await C.conectar(C.urlDeParte('menu'));
  try {
    const { rows } = await cliente.query(
      `UPDATE products p SET image_url = ${deshacer ? 'NULL' : 'f.foto'}
       FROM unnest($1::text[], $2::text[], $3::text[]) AS f(restaurante, plato, foto)
       JOIN restaurants r ON r.name = f.restaurante
       WHERE p.restaurant_id = r.id AND p.name = f.plato
         AND ${deshacer ? 'p.image_url = f.foto' : "COALESCE(p.image_url, '') = ''"}
       RETURNING p.name`, columnas
    );
    console.log(`${deshacer ? 'Fotos quitadas' : 'Fotos puestas'}: ${rows.length}.${rows.map((p) => `\n  ${p.name}`).join('')}`);
  } finally { await cliente.end(); }
}

module.exports = { FOTOS };
if (require.main === module) principal().catch((error) => { console.error('Error:', error.message); process.exit(1); });
