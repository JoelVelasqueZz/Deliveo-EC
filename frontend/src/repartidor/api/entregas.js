import api from '../../compartido/api/api';

const datos = (promesa) => promesa.then((respuesta) => respuesta.data);

const deliveryService = {
  getAvailableOrders: () => datos(api.get('/delivery/available-orders')),
  acceptOrder: (id) => datos(api.post(`/delivery/accept-order/${id}`)),
  markAsDelivering: (id) => datos(api.patch(`/delivery/mark-delivering/${id}`)),
  confirmDelivery: (id, pin) => datos(api.patch(`/delivery/confirm-delivery/${id}`, { pin })),
  getMyDeliveries: () => datos(api.get('/delivery/my-deliveries')),
  getHistory: () => datos(api.get('/delivery/history')),
  getEarnings: () => datos(api.get('/delivery/earnings'))
};

export default deliveryService;
