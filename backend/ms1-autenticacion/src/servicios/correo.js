const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

// MAIL_MODE=gmail envía de verdad. MAIL_MODE=archivo guarda el correo en una carpeta (desarrollo y pruebas).
// ms1-autenticacion y ms3-pedidos tienen cada uno su copia, para no depender uno del otro.
const MODO = process.env.MAIL_MODE || 'gmail';
const CARPETA = process.env.MAIL_DIR || path.join(__dirname, '../../correos-locales');
const { GMAIL_USER } = process.env;
const CLAVE = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, ''); // Google la muestra con espacios
// Dominios reservados para pruebas: nunca se les envía nada, sea cual sea el modo.
const DE_PRUEBA = /[@.](test|invalid|example|localhost|example\.(com|net|org))$/i;

if (!['gmail', 'archivo'].includes(MODO) || (MODO === 'archivo' && process.env.NODE_ENV === 'production')) {
  console.error('MAIL_MODE debe ser gmail (producción) o archivo (solo desarrollo).');
  process.exit(1);
}
if (MODO === 'gmail' && !(GMAIL_USER && CLAVE)) {
  console.warn('Correo sin configurar: faltan GMAIL_USER o GMAIL_APP_PASSWORD. No se enviará ningún correo.');
}

const gmail = MODO === 'gmail' && GMAIL_USER && CLAVE
  ? nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: CLAVE }, connectionTimeout: 10000, socketTimeout: 15000 })
  : null;

/** En lugar de enviarlo: los datos en .json, y lo que se vería y los archivos adjuntos junto a él, para abrirlos. */
const guardar = ({ para, asunto, texto, html, adjuntos }) => {
  fs.mkdirSync(CARPETA, { recursive: true });
  const nombre = path.join(CARPETA, `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.hrtime.bigint()}`);
  const sueltos = adjuntos.filter((a) => !a.cid);
  sueltos.forEach((a) => fs.writeFileSync(`${nombre}-${a.filename}`, a.content));
  const conImagenes = adjuntos.filter((a) => a.cid).reduce((h, a) => h.replaceAll(`cid:${a.cid}`, `data:image/png;base64,${fs.readFileSync(a.path, 'base64')}`), html);
  fs.writeFileSync(`${nombre}.html`, conImagenes);
  fs.writeFileSync(`${nombre}.json`, JSON.stringify({ para, asunto, texto, adjuntos: sueltos.map((a) => `${path.basename(nombre)}-${a.filename}`) }, null, 2));
};

const pausa = (ms) => new Promise((ok) => { setTimeout(ok, ms).unref(); });
// Solo cuando es seguro que Gmail no lo aceptó: repetirlo en otro caso podría enviarlo dos veces
const sePuedeRepetir = (error) => error.command === 'CONN' || ['EDNS', 'ECONNREFUSED'].includes(error.code) || (error.responseCode >= 400 && error.responseCode < 500);

/**
 * @param adjuntos los de nodemailer: { filename, content } o, si va dentro del correo, { filename, path, cid }
 * @param intentos cuántas veces probar si Gmail no responde. Con más de uno puede tardar: no hagas esperar a nadie
 */
const enviar = async ({ para, asunto, texto, html, adjuntos = [], intentos = 1 }) => {
  if (MODO === 'archivo') return guardar({ para, asunto, texto, html, adjuntos });
  if (DE_PRUEBA.test(para)) return;
  if (!gmail) throw new Error('faltan GMAIL_USER o GMAIL_APP_PASSWORD');
  for (let intento = 1; ; intento++) {
    try {
      await gmail.sendMail({ from: { name: 'Deliveo EC', address: GMAIL_USER }, to: para, subject: asunto, text: texto, html, attachments: adjuntos });
      return;
    } catch (error) {
      if (intento >= intentos || !sePuedeRepetir(error)) throw error;
      await pausa(intento * 15 * 1000);
    }
  }
};

module.exports = { enviar };
