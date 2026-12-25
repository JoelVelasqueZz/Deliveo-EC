// Comprobantes de transferencia. El tipo lo decide el contenido, nunca el nombre ni lo que declare el navegador.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CARPETA = process.env.RECEIPTS_DIR || path.join(__dirname, '../../comprobantes');
const MAXIMO = 5 * 1024 * 1024;
const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Cada función devuelve el archivo limpio (cortado donde termina la imagen) o null si no es de ese tipo.
const leerPng = (b) => {
  if (!b.subarray(0, 8).equals(FIRMA_PNG)) return null;
  let pos = 8; let datos = false;
  while (pos + 12 <= b.length) {
    const largo = b.readUInt32BE(pos);
    const fin = pos + 12 + largo;
    if (fin > b.length) return null;
    const tipo = b.toString('latin1', pos + 4, pos + 8);
    if (zlib.crc32(b.subarray(pos + 4, fin - 4)) !== b.readUInt32BE(fin - 4)) return null;
    if (pos === 8 && !(tipo === 'IHDR' && largo === 13 && b.readUInt32BE(pos + 8) > 0 && b.readUInt32BE(pos + 12) > 0)) return null;
    if (tipo === 'IDAT') datos = true;
    if (tipo === 'IEND') return datos ? b.subarray(0, fin) : null;
    pos = fin;
  }
  return null;
};

const leerJpg = (b) => {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let pos = 2; let tamano = false;
  while (pos + 4 <= b.length) {
    if (b[pos] !== 0xff) return null;
    const marca = b[pos + 1];
    if (marca === 0xff) { pos += 1; continue; } // relleno permitido entre segmentos
    if (marca === 0xd9) return null; // termina sin haber imagen
    const largo = b.readUInt16BE(pos + 2);
    if (largo < 2 || pos + 2 + largo > b.length) return null;
    if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
      if (largo < 8 || b.readUInt16BE(pos + 5) === 0 || b.readUInt16BE(pos + 7) === 0) return null;
      tamano = true;
    }
    pos += 2 + largo;
    if (marca === 0xda) { // datos de la imagen: siguen hasta la próxima marca real
      if (!tamano) return null;
      const inicio = pos;
      while (pos + 1 < b.length && !(b[pos] === 0xff && b[pos + 1] !== 0x00 && b[pos + 1] !== 0xff && !(b[pos + 1] >= 0xd0 && b[pos + 1] <= 0xd7))) pos += 1;
      if (pos + 1 >= b.length || pos === inicio) return null; // cortado
      if (b[pos + 1] === 0xd9) return b.subarray(0, pos + 2);
    }
  }
  return null;
};

const leerPdf = (b) => {
  if (!/^%PDF-[12]\.\d/.test(b.toString('latin1', 0, 8))) return null;
  const final = b.toString('latin1', Math.max(0, b.length - 1024));
  const cierre = final.match(/startxref\s+(\d+)\s+%%EOF\s*$/);
  if (!cierre || Number(cierre[1]) >= b.length) return null;
  const indice = b.toString('latin1', Number(cierre[1]), Number(cierre[1]) + 40);
  return /^\s*(xref\s|\d+\s+\d+\s+obj)/.test(indice) ? b : null;
};

const TIPOS = {
  'image/jpeg': { nombre: 'JPG', ext: 'jpg', leer: leerJpg },
  'image/png': { nombre: 'PNG', ext: 'png', leer: leerPng },
  'application/pdf': { nombre: 'PDF', ext: 'pdf', leer: leerPdf }
};

const reconocer = (contenido) => {
  for (const [mime, tipo] of Object.entries(TIPOS)) {
    const limpio = tipo.leer(contenido);
    if (limpio) return { mime, ...tipo, limpio };
  }
  return null;
};

/** Devuelve { error } o { limpio }. */
const revisar = (contenido, declarado) => {
  if (!Buffer.isBuffer(contenido) || contenido.length === 0) return { error: 'El archivo está vacío' };
  if (!TIPOS[declarado]) return { error: 'El comprobante debe ser JPG, PNG o PDF' };
  const real = reconocer(contenido);
  if (!real) return { error: `El archivo no es un ${TIPOS[declarado].nombre} válido o está dañado` };
  if (real.mime !== declarado) return { error: `El archivo dice ser ${TIPOS[declarado].nombre}, pero su contenido es ${real.nombre}` };
  return { limpio: real.limpio };
};

// Un archivo por pedido, con el id como nombre. El id viene siempre de la base, no de la petición.
const ruta = (orderId) => path.join(CARPETA, orderId);
const existe = (orderId) => fs.existsSync(ruta(orderId));
const guardar = (orderId, contenido) => {
  fs.mkdirSync(CARPETA, { recursive: true });
  fs.writeFileSync(`${ruta(orderId)}.parcial`, contenido);
  fs.renameSync(`${ruta(orderId)}.parcial`, ruta(orderId)); // nunca queda a medias
};
const leer = (orderId) => {
  if (!existe(orderId)) return null;
  const contenido = fs.readFileSync(ruta(orderId));
  const real = reconocer(contenido);
  return real && { contenido, mime: real.mime, ext: real.ext };
};

/** Responde con el archivo de forma que el navegador nunca lo ejecute ni lo guarde. */
const enviarArchivo = (res, archivo, nombre) => {
  res.set({
    'Content-Type': archivo.mime,
    'Content-Disposition': `${archivo.ext === 'pdf' ? 'attachment' : 'inline'}; filename="${nombre}.${archivo.ext}"`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, no-store'
  });
  res.send(archivo.contenido);
};

module.exports = { MAXIMO, revisar, existe, guardar, leer, enviarArchivo };
