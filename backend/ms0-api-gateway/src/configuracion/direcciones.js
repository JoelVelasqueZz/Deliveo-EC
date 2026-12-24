// Dónde está cada servicio y la web.
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

const SERVICES = {
  auth: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  menu: process.env.MENU_SERVICE_URL || 'http://localhost:3002',
  orders: process.env.ORDER_SERVICE_URL || 'http://localhost:3003',
  payments: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3004'
};

module.exports = { SERVICES, FRONTEND_URL };
