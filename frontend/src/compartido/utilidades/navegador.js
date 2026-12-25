// Lo que el navegador solo ofrece en localhost o con HTTPS, y que también hace falta al abrir la web por la IP del wifi.

/** Un identificador aleatorio (UUID v4). */
export const nuevoId = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((n) => n.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
};

/** Copia un texto. Devuelve si se pudo. */
export const copiarTexto = async (texto) => {
  if (navigator.clipboard) return navigator.clipboard.writeText(texto).then(() => true, () => false);
  const campo = document.createElement('textarea');
  const antes = document.activeElement;
  campo.value = texto;
  campo.readOnly = true;
  campo.style.cssText = 'position:fixed;opacity:0';
  // Dentro de la ventana abierta, si la hay: fuera de ella no puede tomar el foco
  (antes?.closest('dialog, [role=dialog]') ?? document.body).append(campo);
  campo.select();
  const bien = document.execCommand('copy');
  campo.remove();
  antes?.focus();
  return bien;
};

/** Google no devuelve a nadie a una dirección con números: solo a localhost o a un dominio. */
export const puedeUsarGoogle = () => !/^[\d.]+$/.test(location.hostname);
