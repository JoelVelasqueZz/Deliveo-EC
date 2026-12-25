import { esRetiro } from '../utilidades/estado-pedido';
import './Pin.css';

export const tienePin = (order) => Boolean(order.delivery_pin) && ['preparing', 'ready', 'delivering'].includes(order.status);

/** El talón de la comanda: el PIN que el cliente dicta al recibir. El repartidor y el restaurante nunca lo ven en su pantalla. */
function PinDeEntrega({ order, ocupado, onRenovar }) {
  const quien = esRetiro(order) ? 'al restaurante cuando retires tu pedido' : 'al repartidor cuando tengas tu pedido en la mano';
  return (
    <div className="pin-talon">
      <div>
        <h2>Tu PIN de entrega</h2>
        <p>{order.pin_blocked ? 'Se bloqueó por varios intentos fallidos. Genera otro para poder recibir tu pedido.' : `Díctaselo ${quien}. No lo compartas antes.`}</p>
        <button type="button" className="link-button" onClick={onRenovar} disabled={ocupado}>Generar otro PIN</button>
      </div>
      <p className={`pin-digits ${order.pin_blocked ? 'blocked' : ''}`} aria-label={`PIN ${order.delivery_pin.split('').join(' ')}`}>{order.delivery_pin}</p>
    </div>
  );
}

export default PinDeEntrega;
