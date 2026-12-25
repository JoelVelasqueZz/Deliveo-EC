// El comprobante en PDF. Media hoja A4 (A5): se lee bien en el celular y se puede imprimir.
const path = require('path');
const PDFDocument = require('pdfkit');
const { LOGO } = require('./plantilla-correo');

const recurso = (nombre) => path.join(__dirname, '../recursos', nombre);
const MORA = '#6e1538';
const MARACUYA = '#ffc02e';
const TINTA = '#2a0f1b';
const GRIS = '#6b5961';
const LINEA = '#e6dee2';
const MARGEN = 32;
const PIE = 46; // alto reservado abajo de cada página

/** Las letras incluidas no tienen emojis ni otros alfabetos: sin esto saldrían cuadros vacíos. */
const legible = (texto) => String(texto).normalize('NFC').replace(/[^\u0020-\u017f\u2010-\u202f€]/gu, '').replace(/ {2,}/g, ' ').trim();

/** @param c lo que devuelve comprobanteDe. Devuelve un Buffer. */
const pdfDe = (c) => new Promise((listo, fallo) => {
  const doc = new PDFDocument({
    size: 'A5', margins: { top: MARGEN, bottom: PIE, left: MARGEN, right: MARGEN }, bufferPages: true, lang: 'es-EC',
    info: { Title: `Comprobante del pedido ${c.numero}`, Author: 'Deliveo EC', Subject: 'Sin validez tributaria' }
  });
  const partes = [];
  doc.on('data', (p) => partes.push(p));
  doc.on('end', () => listo(Buffer.concat(partes)));
  doc.on('error', fallo);
  doc.registerFont('normal', recurso('asap-400.ttf')).registerFont('fuerte', recurso('asap-700.ttf')).registerFont('titulo', recurso('sansita-800.ttf'));

  const ancho = doc.page.width - MARGEN * 2;
  const derecha = MARGEN + ancho;
  const limite = doc.page.height - PIE;
  const letra = (fuente, tamano, color = TINTA) => doc.font(fuente).fontSize(tamano).fillColor(color);
  /** Si lo que sigue no cabe, empieza otra página. */
  const caben = (alto) => { if (doc.y + alto > limite) doc.addPage(); };
  const raya = (y, color = LINEA, grosor = 0.75) => doc.moveTo(MARGEN, y).lineTo(derecha, y).lineWidth(grosor).strokeColor(color).stroke();

  // Cabecera
  doc.rect(0, 0, doc.page.width, 76).fill(MORA);
  doc.rect(0, 76, doc.page.width, 4).fill(MARACUYA);
  doc.image(LOGO.path, MARGEN, 21, { width: 34 });
  letra('titulo', 20, '#ffffff').text('Deliveo EC', MARGEN + 43, 26, { lineBreak: false });
  letra('normal', 9, '#ffffff').text('Comprobante de pedido', MARGEN, 24, { width: ancho, align: 'right' });
  letra('fuerte', 13, '#ffffff').text(`#${c.numero}`, MARGEN, 37, { width: ancho, align: 'right' });

  // Restaurante, cliente, fecha, entrega y pago, en dos columnas
  const columna = (ancho - 20) / 2;
  const altoDe = ({ lineas }) => 14 + lineas.reduce((suma, l) => suma + letra('normal', 9).heightOfString(legible(l), { width: columna }), 0);
  const dibujar = ({ titulo, lineas }, x, y) => {
    letra('fuerte', 8.5, MORA).text(titulo, x, y, { width: columna });
    doc.y = y + 13;
    lineas.forEach((l) => letra('normal', 9).text(legible(l), x, doc.y, { width: columna }));
  };
  let y = 98;
  for (let i = 0; i < c.datos.length; i += 2) {
    const par = c.datos.slice(i, i + 2);
    par.forEach((d, n) => dibujar(d, MARGEN + n * (columna + 20), y));
    y += Math.max(...par.map(altoDe)) + 10;
  }
  doc.y = y + 4;

  // Platos e importes: nombre a la izquierda, valor a la derecha
  const valores = 74;
  const fila = ({ nombre, valor, detalle = [], total }) => {
    const tamano = total ? 14 : 10;
    const fuente = total ? 'fuerte' : 'normal';
    const texto = legible(nombre);
    const alto = letra(fuente, tamano).heightOfString(texto, { width: ancho - valores - 10 });
    const altoDetalle = detalle.reduce((suma, d) => suma + letra('normal', 8).heightOfString(legible(d), { width: ancho - valores - 22 }), 0);
    caben(alto + altoDetalle + 10);
    const arriba = doc.y;
    letra(fuente, tamano).text(valor, derecha - valores, arriba, { width: valores, align: 'right' });
    letra(fuente, tamano).text(texto, MARGEN, arriba, { width: ancho - valores - 10 });
    detalle.forEach((d) => letra('normal', 8, GRIS).text(legible(d), MARGEN + 12, doc.y, { width: ancho - valores - 22 }));
    doc.y += 5;
  };
  raya(doc.y);
  doc.y += 9;
  letra('titulo', 13).text('Lo que pediste', MARGEN, doc.y);
  doc.y += 5;
  c.platos.forEach(fila);
  caben(c.importes.length * 19 + 20); // el desglose no se parte entre dos páginas
  doc.y += 2;
  raya(doc.y);
  doc.y += 8;
  c.importes.forEach((i) => {
    if (i.total) { doc.y += 2; raya(doc.y, TINTA, 1.25); doc.y += 8; }
    fila(i);
  });

  // Pie de cada página. Sin margen abajo, para que escribir ahí no abra otra página
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    raya(doc.page.height - PIE + 8);
    letra('normal', 7.5, GRIS).text(c.aviso, MARGEN, doc.page.height - PIE + 15, { width: ancho - 60 });
    if (count > 1) doc.text(`${i + 1} de ${count}`, MARGEN, doc.page.height - PIE + 15, { width: ancho, align: 'right' });
  }
  doc.end();
});

module.exports = { pdfDe };
