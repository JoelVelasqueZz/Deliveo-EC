// El diseño de todos los correos: una sola columna que se lee igual en el celular y en la computadora.
// Los programas de correo no entienden CSS moderno: por eso las tablas y los estilos en cada etiqueta.
// Es el mismo archivo, con su logo, en ms1-autenticacion y ms3-pedidos.
const path = require('path');

const MORA = '#6e1538';
const TINTA = '#2a0f1b';
const GRIS = '#6b5961';
const LINEA = '#e6dee2';
const PANEL = '#f6f2f4';
const LETRA = "font-family:Asap,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const LOGO = { filename: 'deliveo-ec.png', path: path.join(__dirname, 'logo-correo.png'), cid: 'logo@deliveo', contentDisposition: 'inline' };

const escapar = (texto) => String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- Las piezas. Reciben texto y lo escapan ellas ----------
const parrafo = (texto, { suave = false } = {}) => `<p style="margin:0 0 16px;${LETRA};font-size:${suave ? 14 : 16}px;line-height:1.5;color:${suave ? GRIS : TINTA}">${escapar(texto)}</p>`;
const subtitulo = (texto) => `<h2 style="margin:24px 0 8px;${LETRA};font-size:14px;line-height:1.4;color:${MORA}">${escapar(texto)}</h2>`;
/** Un dato que hay que leer o copiar: el código, el PIN. */
const destacado = (texto) => `<p style="margin:4px 0 20px;padding:16px 8px;background:#fff1cb;border-radius:8px;${LETRA};font-size:32px;line-height:1.2;font-weight:bold;letter-spacing:8px;text-align:center;color:${TINTA}">${escapar(texto)}</p>`;
/** Filas de dos columnas: { nombre, valor, detalle, total }. */
const filas = (lista) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse">${lista.map(({ nombre, valor, detalle, total }) => {
  const celda = `padding:${total ? '14px' : '7px'} 0 7px;vertical-align:top;${LETRA};font-size:${total ? 20 : 15}px;line-height:1.4;color:${TINTA};${total ? `border-top:2px solid ${TINTA};font-weight:bold;` : ''}`;
  return `<tr><td style="${celda}">${escapar(nombre)}${(detalle ?? []).map((d) => `<br><span style="font-size:13px;color:${GRIS}">${escapar(d)}</span>`).join('')}</td>`
    + `<td align="right" style="${celda}padding-left:16px;white-space:nowrap">${escapar(valor)}</td></tr>`;
}).join('')}</table>`;
const datos = (lista) => lista.map(({ titulo, lineas }) => subtitulo(titulo) + lineas.map((l) => `<p style="margin:0 0 2px;${LETRA};font-size:15px;line-height:1.5;color:${TINTA}">${escapar(l)}</p>`).join('')).join('');
const boton = ({ texto, enlace }) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px"><tr><td style="background:${MORA};border-radius:8px"><a href="${escapar(enlace)}" style="display:inline-block;padding:14px 26px;${LETRA};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${escapar(texto)}</a></td></tr></table>`;

/**
 * Un correo completo.
 * @param avance lo que se lee en la bandeja junto al asunto
 * @param cuerpo las piezas de arriba, unidas
 * @param pie    por qué llega este correo
 */
const plantilla = ({ titulo, avance, cuerpo, pie = 'Recibes este correo porque tienes una cuenta en Deliveo EC.' }) => ({
  html: `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapar(titulo)}</title></head>
<body style="margin:0;padding:0;background:${PANEL}">
<div style="display:none;max-height:0;overflow:hidden">${escapar(avance)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PANEL}"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="padding:18px 24px;background:${MORA}"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="cid:${LOGO.cid}" width="36" height="36" alt="" style="display:block;border:0"></td>
<td style="padding-left:10px;${LETRA};font-size:20px;font-weight:bold;color:#ffffff">Deliveo EC</td></tr></table></td></tr>
<tr><td style="height:4px;background:#ffc02e;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:28px 24px 24px">
<h1 style="margin:0 0 16px;${LETRA};font-size:26px;line-height:1.2;color:${TINTA}">${escapar(titulo)}</h1>
${cuerpo}
</td></tr>
<tr><td style="padding:16px 24px 22px;border-top:1px solid ${LINEA};${LETRA};font-size:13px;line-height:1.5;color:${GRIS}">${escapar(pie)}</td></tr>
</table></td></tr></table></body></html>`,
  adjuntos: [LOGO]
});

module.exports = { plantilla, parrafo, subtitulo, destacado, filas, datos, boton, LOGO };
