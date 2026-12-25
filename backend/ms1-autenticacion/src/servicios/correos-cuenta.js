// Los correos sobre la cuenta: códigos de verificación y recuperación de contraseña.
const { enviar, escapar } = require('./correo');

const USOS = { entrar: 'iniciar sesión', confirmar: 'quitar o cambiar tu verificación en dos pasos' };

const enviarCodigo = (para, nombre, codigo, uso = 'entrar') => enviar({
  para,
  asunto: 'Tu código de verificación - Deliveo EC',
  texto: `Hola ${nombre}:\n\nTu código para ${USOS[uso]} es ${codigo}. Vence en 10 minutos.\n\nSi no fuiste tú, cambia tu contraseña.`,
  html: `<p>Hola ${escapar(nombre)}:</p><p>Tu código para ${USOS[uso]} es:</p><p style="font-size:28px;letter-spacing:6px"><strong>${codigo}</strong></p><p>Vence en 10 minutos. Si no fuiste tú, cambia tu contraseña.</p>`
});

const enviarRecuperacion = (para, nombre, enlace) => enviar({
  para,
  asunto: 'Recupera tu contraseña - Deliveo EC',
  texto: `Hola ${nombre}:\n\nPara elegir una contraseña nueva abre este enlace (vence en 1 hora):\n${enlace}\n\nSi no lo pediste, ignora este correo.`,
  html: `<p>Hola ${escapar(nombre)}:</p><p>Para elegir una contraseña nueva abre este enlace (vence en 1 hora):</p><p><a href="${escapar(enlace)}">Cambiar mi contraseña</a></p><p>Si no lo pediste, ignora este correo.</p>`
});

const enviarInvitacion = (para, nombre, restaurante, enlace, horas) => enviar({
  para,
  asunto: `Tu cuenta de ${restaurante} - Deliveo EC`,
  texto: `Hola ${nombre}:\n\nYa puedes administrar ${restaurante} en Deliveo EC. Elige tu contraseña con este enlace (vence en ${horas} horas):\n${enlace}\n\nTu usuario es ${para}.`,
  html: `<p>Hola ${escapar(nombre)}:</p><p>Ya puedes administrar <strong>${escapar(restaurante)}</strong> en Deliveo EC. Elige tu contraseña con este enlace (vence en ${horas} horas):</p><p><a href="${escapar(enlace)}">Poner mi contraseña</a></p><p>Tu usuario es ${escapar(para)}.</p>`
});

module.exports = { enviarCodigo, enviarRecuperacion, enviarInvitacion };
