// El panel todavía es de un solo restaurante: lo nuevo se crea en el primero.
// Con varios, el restaurante saldrá de la cuenta de quien administra.
const PRIMER_RESTAURANTE = '(SELECT id FROM restaurants ORDER BY created_at, id LIMIT 1)';

module.exports = { PRIMER_RESTAURANTE };
