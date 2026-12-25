// Los correos de un pedido: el comprobante al entregarse o retirarse, y lo que pasa con el dinero si se cancela.
// Lo demás se cuenta dentro de la app (servicios/avisos.js).
const { enviar } = require('./correo');
const { plantilla, parrafo, subtitulo, filas, datos, boton } = require('./plantilla-correo');
const { comprobanteDe, platosDe, numeroDe, dolares } = require('./comprobante');
const { pdfDe } = require('./comprobante-pdf');
const { buscarUsuarios } = require('./usuarios');

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const PIE = 'Recibes este correo por un pedido que hiciste en Deliveo EC.';
const INTENTOS = 3;
const enlaceDe = (order) => `${FRONTEND_URL}/orders/${order.id}`;
const enTexto = (lista) => lista.map(({ nombre, detalle = [], valor }) => [`${nombre}: ${valor}`, ...detalle.map((d) => `  ${d}`)].join('\n')).join('\n');

const clienteDe = async (order) => (await buscarUsuarios([order.user_id])).get(order.user_id);
const mandar = (order, cliente, { asunto, titulo, avance, cuerpo, texto, enlace = { texto: 'Ver el pedido', enlace: enlaceDe(order) }, adjuntos = [], pie = PIE }) => {
  const { html, adjuntos: imagenes } = plantilla({ titulo, avance, pie, cuerpo: parrafo(`Hola ${cliente.name}:`) + cuerpo + boton(enlace) });
  return enviar({
    para: cliente.email, asunto: `${asunto} #${numeroDe(order.id)} - Deliveo EC`, intentos: INTENTOS, html, adjuntos: [...imagenes, ...adjuntos],
    texto: [`Hola ${cliente.name}:`, ...texto, `${enlace.texto}: ${enlace.enlace}`, pie].join('\n\n')
  });
};

const correoComprobante = async (order, cliente) => {
  const c = await comprobanteDe(order, cliente);
  const saludo = `${order.fulfillment === 'pickup' ? 'Retiraste' : 'Recibiste'} tu pedido de ${c.restaurante}. Este es tu comprobante; también va en PDF.`;
  await mandar(order, cliente, {
    asunto: 'Comprobante de tu pedido',
    titulo: '¡Buen provecho!',
    avance: `${c.restaurante}, ${c.total}. Tu comprobante va adjunto.`,
    cuerpo: parrafo(saludo) + subtitulo(`Pedido #${c.numero}`) + filas(c.platos) + filas(c.importes) + datos(c.datos),
    texto: [saludo, `Pedido #${c.numero}\n${enTexto(c.platos)}`, enTexto(c.importes), ...c.datos.map((d) => `${d.titulo}\n${d.lineas.join('\n')}`)],
    enlace: { texto: 'Calificar el pedido', enlace: enlaceDe(order) },
    pie: `${c.aviso} ${PIE}`,
    adjuntos: [{ filename: `comprobante-${c.numero}.pdf`, content: await pdfDe(c), contentType: 'application/pdf' }]
  });
};

/** Qué pasa con el dinero de un pedido cancelado. */
const delPago = (order) => ({
  refunded: `Te devolvimos ${dolares(order.total)}, lo mismo que pagaste.`,
  refund_pending: `Tu transferencia de ${dolares(order.total)} estaba aprobada. Te la devolveremos completa y te avisaremos por correo.`,
  refund_review: 'Subiste un comprobante que todavía no habíamos revisado. Si el dinero llegó, te lo devolveremos completo y te avisaremos por correo.'
}[order.payment_status] ?? 'No se te cobró nada.');

const correoCancelacion = async (order, cliente) => {
  const quien = order.cancelled_by === 'customer' ? `Cancelaste tu pedido de ${order.restaurant_name}.` : `No pudimos completar tu pedido de ${order.restaurant_name}.`;
  const motivo = order.cancelled_by !== 'customer' && order.cancel_reason;
  const platos = [...await platosDe(order.id), { nombre: 'Total', valor: dolares(order.total), total: true }];
  await mandar(order, cliente, {
    asunto: 'Pedido cancelado',
    titulo: 'Tu pedido se canceló',
    avance: motivo || delPago(order),
    cuerpo: parrafo(quien) + (motivo ? subtitulo('Motivo') + parrafo(motivo) : '') + subtitulo('Tu dinero') + parrafo(delPago(order)) + subtitulo(`Pedido #${numeroDe(order.id)}`) + filas(platos),
    texto: [quien, ...(motivo ? [`Motivo: ${motivo}`] : []), delPago(order), `Pedido #${numeroDe(order.id)}\n${enTexto(platos)}`]
  });
};

/** El administrador cerró la devolución de una transferencia. */
const correoDevolucion = async (order, cliente, llego) => {
  const que = llego ? `Te devolvimos la transferencia de ${dolares(order.total)} por tu pedido cancelado de ${order.restaurant_name}.`
    : `Revisamos el comprobante de tu pedido cancelado de ${order.restaurant_name} y la transferencia no llegó, así que no hay nada que devolver.`;
  const despues = llego ? 'Según tu banco, puede tardar en verse en tu cuenta.' : 'Si tu banco sí te descontó el dinero, pídele el detalle del movimiento.';
  await mandar(order, cliente, {
    asunto: llego ? 'Devolución realizada' : 'Revisamos tu transferencia',
    titulo: llego ? 'Te devolvimos tu dinero' : 'La transferencia no llegó',
    avance: que,
    cuerpo: parrafo(que) + parrafo(despues, { suave: true }),
    texto: [que, despues]
  });
};

/** Busca al cliente y le escribe. Si falla solo queda en el registro: un correo no puede estropear un pedido. */
const escribir = (correo) => async (order, ...datosDelCorreo) => {
  try {
    const cliente = await clienteDe(order);
    if (cliente) await correo(order, cliente, ...datosDelCorreo);
  } catch (error) {
    console.error('Error al enviar el correo del pedido:', error.message);
  }
};

module.exports = {
  enviarComprobante: escribir(correoComprobante), enviarCancelacion: escribir(correoCancelacion), enviarDevolucion: escribir(correoDevolucion), clienteDe
};
