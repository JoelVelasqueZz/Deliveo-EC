// Lo que pasa cuando el pedido ya se entregó: reseñas, reclamos y pedir lo mismo otra vez.
const resenas = require('../servicios/resenas');
const reclamos = require('../servicios/reclamos');
const { repetir } = require('../servicios/repetir');
const { enviarArchivo } = require('../servicios/comprobantes');
const { ruta, rechazar, esUuid } = require('../servicios/interno');

const paginaDe = (req) => Math.max(1, parseInt(req.query.page) || 1);

const createReview = ruta(async (req) => {
  await resenas.calificar(req.params.id, req.user.userId, req.body);
  req.res.status(201);
  return { message: '¡Gracias por tu reseña!' };
});

// Cualquiera puede leerlas, igual que el menú
const getPublicReviews = ruta((req) => {
  if (!esUuid(req.query.restaurant_id)) throw rechazar(400, 'Restaurante inválido');
  return resenas.resenasDe(req.query.restaurant_id, paginaDe(req));
});
const getMyReviews = ruta((req) => resenas.resenasDe(req.alcance, paginaDe(req)));
const replyReview = ruta(async (req) => {
  await resenas.responder(req.params.id, req.alcance, req.body.reply);
  return { message: 'Respuesta publicada' };
});

const createIssue = ruta(async (req) => {
  await reclamos.reclamar(req.params.id, req.user.userId, req.body);
  req.res.status(201);
  return { message: 'Recibimos tu reclamo. Te avisaremos cuando lo revisemos' };
});
const uploadIssuePhoto = ruta(async (req) => {
  await reclamos.ponerFoto(req.params.id, req.user.userId, req.body, (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase());
  req.res.status(201);
  return { message: 'Foto recibida' };
});
const getIssuePhoto = async (req, res) => {
  try {
    const archivo = await reclamos.leerFoto(req.params.id, req.user);
    if (!archivo) return res.status(404).json({ error: 'Foto no encontrada' });
    enviarArchivo(res, archivo, `reclamo-${req.params.id.slice(0, 8)}`);
  } catch (error) {
    console.error('Error al leer la foto:', error.message);
    res.status(500).json({ error: 'Error al leer la foto' });
  }
};

const getIssues = ruta((req) => {
  const { status = null } = req.query;
  if (status && !['open', 'approved', 'rejected'].includes(status)) throw rechazar(400, 'Estado inválido');
  return reclamos.reclamos({ estado: status || null, restaurante: req.alcance, pagina: paginaDe(req) });
});
const resolveIssue = ruta(async (req) => {
  await reclamos.resolver(req.params.id, req.user.userId, req.body);
  return { message: req.body.approve ? 'Reclamo aprobado: el cliente ya tiene su cupón' : 'Reclamo rechazado' };
});

const repeatOrder = ruta((req) => repetir(req.params.id, req.user.userId));

module.exports = { createReview, getPublicReviews, getMyReviews, replyReview, createIssue, uploadIssuePhoto, getIssuePhoto, getIssues, resolveIssue, repeatOrder };
