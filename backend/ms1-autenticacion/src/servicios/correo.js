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

const escapar = (texto) => String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const enviar = async ({ para, asunto, texto, html }) => {
  if (MODO === 'archivo') {
    fs.mkdirSync(CARPETA, { recursive: true });
    const nombre = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.hrtime.bigint()}.json`;
    fs.writeFileSync(path.join(CARPETA, nombre), JSON.stringify({ para, asunto, texto }, null, 2));
    return;
  }
  if (DE_PRUEBA.test(para)) return;
  if (!gmail) throw new Error('faltan GMAIL_USER o GMAIL_APP_PASSWORD');
  await gmail.sendMail({ from: { name: 'Deliveo EC', address: GMAIL_USER }, to: para, subject: asunto, text: texto, html });
};

module.exports = { enviar, escapar };
