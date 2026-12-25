// Los correos sobre la cuenta: códigos de verificación, recuperación de contraseña e invitación de un restaurante.
const { enviar } = require('./correo');
const { plantilla, parrafo, destacado, boton } = require('./plantilla-correo');

const USOS = { entrar: 'iniciar sesión', confirmar: 'quitar o cambiar tu verificación en dos pasos' };

const enviarCodigo = (para, nombre, codigo, uso = 'entrar') => enviar({
  para,
  asunto: 'Tu código de verificación - Deliveo EC',
  texto: `Hola ${nombre}:\n\nTu código para ${USOS[uso]} es ${codigo}. Vence en 10 minutos.\n\nSi no fuiste tú, cambia tu contraseña.`,
  ...plantilla({
    titulo: 'Tu código de verificación',
    avance: `Úsalo para ${USOS[uso]}. Vence en 10 minutos.`,
    cuerpo: parrafo(`Hola ${nombre}:`) + parrafo(`Este es tu código para ${USOS[uso]}:`) + destacado(codigo)
      + parrafo('Vence en 10 minutos. No se lo des a nadie: Deliveo EC nunca te lo va a pedir.') + parrafo('Si no fuiste tú, cambia tu contraseña.', { suave: true })
  })
});

const enviarRecuperacion = (para, nombre, enlace) => enviar({
  para,
  asunto: 'Recupera tu contraseña - Deliveo EC',
  texto: `Hola ${nombre}:\n\nPara elegir una contraseña nueva abre este enlace (vence en 1 hora):\n${enlace}\n\nSi no lo pediste, ignora este correo.`,
  ...plantilla({
    titulo: 'Elige una contraseña nueva',
    avance: 'El enlace vence en 1 hora.',
    cuerpo: parrafo(`Hola ${nombre}:`) + parrafo('Pediste cambiar tu contraseña. El enlace sirve una sola vez y vence en 1 hora.')
      + boton({ texto: 'Cambiar mi contraseña', enlace }) + parrafo('Si no lo pediste, ignora este correo: tu contraseña sigue siendo la misma.', { suave: true })
  })
});

const enviarInvitacion = (para, nombre, restaurante, enlace, horas) => enviar({
  para,
  asunto: `Tu cuenta de ${restaurante} - Deliveo EC`,
  texto: `Hola ${nombre}:\n\nYa puedes administrar ${restaurante} en Deliveo EC. Elige tu contraseña con este enlace (vence en ${horas} horas):\n${enlace}\n\nTu usuario es ${para}.`,
  ...plantilla({
    titulo: `Ya puedes administrar ${restaurante}`,
    avance: `Elige tu contraseña. El enlace vence en ${horas} horas.`,
    cuerpo: parrafo(`Hola ${nombre}:`) + parrafo(`Tu restaurante ya está en Deliveo EC. Elige tu contraseña para entrar a tu panel: ahí recibes los pedidos, cambias el menú y ves tus ventas.`)
      + boton({ texto: 'Elegir mi contraseña', enlace }) + parrafo(`Tu usuario es ${para}. El enlace vence en ${horas} horas.`, { suave: true }),
    pie: 'Recibes este correo porque un administrador de Deliveo EC creó esta cuenta para tu restaurante.'
  })
});

module.exports = { enviarCodigo, enviarRecuperacion, enviarInvitacion };
