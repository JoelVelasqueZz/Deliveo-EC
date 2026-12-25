import api from '../../compartido/api/api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

export const paymentService = {
  processPayment: (pago) => datos(api.post('/payments', pago)),
  // Propina con tarjeta después de la entrega
  tip: (propina) => datos(api.post('/payments/tip', propina))
};
