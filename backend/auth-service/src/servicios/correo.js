const fs = require('fs');
const path = require('path');

// MAIL_MODE=archivo guarda el correo en una carpeta en vez de enviarlo (desarrollo y pruebas).
const MODO = process.env.MAIL_MODE || 'resend';
const CARPETA = process.env.MAIL_DIR || path.join(__dirname, '../../correos-locales');

if (MODO === 'archivo' && process.env.NODE_ENV === 'production') {
  console.error('MAIL_MODE=archivo no se puede usar en producción.');
  process.exit(1);
}
if (MODO !== 'archivo' && !(process.env.RESEND_API_KEY && process.env.MAIL_FROM)) {
  console.warn('Correo sin configurar: faltan RESEND_API_KEY o MAIL_FROM. No funcionarán la recuperación de contraseña ni los dos pasos por correo.');
}

const escapar = (texto) => String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const enviar = async ({ para, asunto, texto, html }) => {
  if (MODO === 'archivo') {
    fs.mkdirSync(CARPETA, { recursive: true });
    const nombre = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.hrtime.bigint()}.json`;
    fs.writeFileSync(path.join(CARPETA, nombre), JSON.stringify({ para, asunto, texto }, null, 2));
    return;
  }

  const respuesta = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [para], subject: asunto, text: texto, html }),
    signal: AbortSignal.timeout(10000)
  });
  if (!respuesta.ok) {
    const detalle = await respuesta.json().catch(() => ({}));
    throw new Error(`Resend respondió ${respuesta.status} (${detalle.name || 'sin detalle'})`);
  }
};

const enviarCodigo = (para, nombre, codigo) => enviar({
  para,
  asunto: 'Tu código de verificación - DELIVEO EC',
  texto: `Hola ${nombre}:\n\nTu código para iniciar sesión es ${codigo}. Vence en 10 minutos.\n\nSi no fuiste tú, cambia tu contraseña.`,
  html: `<p>Hola ${escapar(nombre)}:</p><p>Tu código para iniciar sesión es:</p><p style="font-size:28px;letter-spacing:6px"><strong>${codigo}</strong></p><p>Vence en 10 minutos. Si no fuiste tú, cambia tu contraseña.</p>`
});

const enviarRecuperacion = (para, nombre, enlace) => enviar({
  para,
  asunto: 'Recupera tu contraseña - DELIVEO EC',
  texto: `Hola ${nombre}:\n\nPara elegir una contraseña nueva abre este enlace (vence en 1 hora):\n${enlace}\n\nSi no lo pediste, ignora este correo.`,
  html: `<p>Hola ${escapar(nombre)}:</p><p>Para elegir una contraseña nueva abre este enlace (vence en 1 hora):</p><p><a href="${escapar(enlace)}">Cambiar mi contraseña</a></p><p>Si no lo pediste, ignora este correo.</p>`
});

module.exports = { enviarCodigo, enviarRecuperacion };
