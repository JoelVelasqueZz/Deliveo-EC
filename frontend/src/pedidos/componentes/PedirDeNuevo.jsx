import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ModalConfirmacion from '../../compartido/componentes/ModalConfirmacion';
import Icono from '../../compartido/componentes/Icono';
import { useCart } from '../../compartido/contexto/ContextoCarrito';
import { orderService } from '../api/pedidos';
import { dinero, mensajeDe } from '../../compartido/utilidades/formato';

/** Llena el carrito con lo mismo de un pedido. Si algo cambió o el carrito tenía cosas, pregunta antes. */
function PedirDeNuevo({ order, className = 'btn btn-outline btn-sm' }) {
  const { cartItems, restaurant, replaceCart, canOrder } = useCart();
  const navigate = useNavigate();
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  if (!canOrder || !['delivered', 'cancelled'].includes(order.status)) return null;

  const llenar = (items) => { replaceCart(items); navigate('/cart'); };
  const pedir = async () => {
    setOcupado(true);
    try {
      const r = await orderService.getRepeat(order.id);
      if (r.items.length > 0 && r.missing.length === 0 && r.changed.length === 0 && cartItems.length === 0) llenar(r.items);
      else setAviso(r);
    } catch (err) {
      setAviso({ items: [], missing: [], changed: [], reason: mensajeDe(err, 'No se pudo revisar el pedido. Inténtalo de nuevo') });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <button className={className} onClick={pedir} disabled={ocupado}><Icono nombre="repetir" /> {ocupado ? 'Revisando...' : 'Pedir de nuevo'}</button>
      {aviso && (
        <ModalConfirmacion titulo={aviso.items.length > 0 ? 'Antes de llenar tu carrito' : 'No se puede repetir'} confirmar={aviso.items.length > 0 ? 'Llenar el carrito' : 'Entendido'} cancelar="Cerrar"
          onConfirmar={() => (aviso.items.length > 0 ? llenar(aviso.items) : setAviso(null))} onCancelar={() => setAviso(null)}>
          {aviso.reason && <p>{aviso.reason}.</p>}
          {aviso.missing.length > 0 && <><p><strong>Ya no está disponible:</strong></p><ul>{aviso.missing.map((nombre, i) => <li key={i}>{nombre}</li>)}</ul></>}
          {aviso.changed.length > 0 && <><p><strong>Cambió de precio:</strong></p><ul>{aviso.changed.map((c, i) => <li key={i}>{c.name}: antes {dinero(c.before)}, ahora {dinero(c.now)}</li>)}</ul></>}
          {aviso.items.length > 0 && cartItems.length > 0 && <p>Se quitará lo que tienes en el carrito de <strong>{restaurant?.name}</strong>.</p>}
        </ModalConfirmacion>
      )}
    </>
  );
}

export default PedirDeNuevo;
