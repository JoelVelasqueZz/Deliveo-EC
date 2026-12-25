import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import deliveryService from '../api/entregas';
import Ruta from '../componentes/Ruta';
import Comanda, { Nota } from '../../compartido/componentes/Comanda';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import EntradaPin from '../../pedidos/componentes/EntradaPin';
import { useEnVivo } from '../../compartido/hooks/useEnVivo';
import { preguntar } from '../../compartido/utilidades/avisos';
import { dinero, diaYHora, mensajeDe } from '../../compartido/utilidades/formato';
import { paymentToCollect } from '../../pedidos/utilidades/pago-pedido';
import { ENTREGA } from '../../pedidos/utilidades/estado-pedido';
import './Reparto.css';

const mapa = (order) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.street}, ${order.city}`)}`;

const MisEntregas = () => {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const fetchDeliveries = useCallback(async () => {
    try {
      const data = await deliveryService.getMyDeliveries();
      setDeliveries(data.deliveries || []);
    } catch (error) {
      console.error('Error al cargar entregas:', error?.message);
      setError('No se pudieron actualizar tus entregas');
    } finally {
      setLoading(false);
    }
  }, []);
  useEnVivo(fetchDeliveries);

  /** Hace un cambio en un pedido y vuelve a cargar la lista. Devuelve si funcionó. */
  const hacer = async (orderId, accion, mensaje) => {
    setProcessing(orderId);
    setError('');
    setAviso('');
    try {
      await accion();
      setAviso(mensaje);
      return true;
    } catch (error) {
      console.error('Error al actualizar la entrega:', error?.message);
      setError(mensajeDe(error, 'No se pudo actualizar la entrega'));
      return false;
    } finally {
      await fetchDeliveries();
      setProcessing(null);
    }
  };
  const recoger = async (order) => await preguntar('¿Ya tienes el pedido?', { texto: 'El cliente verá que va en camino.', confirmar: 'Sí, ya lo tengo', cancelar: 'Todavía no' })
    && hacer(order.id, () => deliveryService.markAsDelivering(order.id), 'El pedido va en camino');
  const dejar = async (order) => await preguntar('¿Dejaste el pedido?', { confirmar: 'Sí, lo dejé', cancelar: 'Todavía no' }) && entregar(order);
  const entregar = (order, pin) => hacer(order.id, () => deliveryService.confirmDelivery(order.id, pin),
    `Entregado.${order.earnings ? ` Ganaste ${dinero(order.earnings)}.` : ''}${order.collect_amount ? ` Cobraste ${dinero(order.collect_amount)} en efectivo.` : ''}`);

  if (loading) return <Cargando texto="Cargando tus entregas..." />;

  const activeDeliveries = deliveries.filter(d => d.status === 'delivering');
  const acceptedOrders = deliveries.filter(d => d.status === 'ready');

  const tarjeta = (order, enCamino) => (
    <Comanda key={order.id} order={order} tono={enCamino ? 'activa' : 'lista'} avance={false}
      sub={<strong>{order.restaurant_name}</strong>}
      lado={order.earnings && <span className="reparto-gana"><strong>+{dinero(order.earnings)}</strong><small>ganas</small></span>}
      pie={enCamino ? (
        <div className="reparto-pie">
          {order.needs_pin
            ? <EntradaPin bloqueado={order.pin_blocked} ocupado={processing === order.id} onConfirmar={(pin) => entregar(order, pin)} />
            : <button onClick={() => dejar(order)} className="btn btn-primary btn-lg" disabled={processing === order.id}>{processing === order.id ? 'Confirmando...' : 'Confirmar entrega'}</button>}
          <a href={mapa(order)} target="_blank" rel="noreferrer" className="btn btn-outline"><Icono nombre="ubicacion" /> Ver en el mapa</a>
        </div>
      ) : <button onClick={() => recoger(order)} className="btn btn-primary btn-lg" disabled={processing === order.id}>{processing === order.id ? 'Un momento...' : 'Marcar como recogido'}</button>}>
      <Ruta order={order} recogido={enCamino} />
      {order.payment_method === 'cash' && <Nota icono="efectivo">{paymentToCollect(order)}</Nota>}
      {order.delivery_instructions && <Nota>{order.delivery_instructions}</Nota>}
      {order.scheduled_for && <Nota icono="calendario">Programado para {diaYHora(order.scheduled_for)}</Nota>}
      <div className="reparto-datos">
        {order.payment_method !== 'cash' && <p><Icono nombre="tarjeta" /> {paymentToCollect(order)}</p>}
        {order.delivery_option && <p><Icono nombre={ENTREGA[order.delivery_option].icono} /> {ENTREGA[order.delivery_option].nombre}</p>}
        <div className="reparto-quien">
          <p><Icono nombre="persona" /> {order.customer_name}</p>
          {order.customer_phone ? <a href={`tel:${order.customer_phone}`} className="btn btn-outline btn-sm"><Icono nombre="telefono" /> {order.customer_phone}</a> : <span className="form-hint">Sin teléfono</span>}
        </div>
      </div>
    </Comanda>
  );

  return (
    <div className="panel-page reparto">
      <header className="panel-cabeza"><h1>Mis entregas</h1></header>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {aviso && <Mensaje tipo="success">{aviso}</Mensaje>}

      {activeDeliveries.length > 0 && (
        <>
          <h2>En camino</h2>
          <div className="reparto-lista">{activeDeliveries.map((order) => tarjeta(order, true))}</div>
        </>
      )}
      {acceptedOrders.length > 0 && (
        <>
          <h2>Por recoger</h2>
          <div className="reparto-lista">{acceptedOrders.map((order) => tarjeta(order, false))}</div>
        </>
      )}
      {deliveries.length === 0 && (
        <Vacio icono="moto" titulo="No llevas ningún pedido" texto="Acepta uno y aquí verás la ruta, el teléfono del cliente y lo que hay que cobrar.">
          <Link to="/delivery/available-orders" className="btn btn-primary">Ver pedidos disponibles</Link>
        </Vacio>
      )}
    </div>
  );
};

export default MisEntregas;
