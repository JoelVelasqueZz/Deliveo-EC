import Icono from '../../compartido/componentes/Icono';

/** De dónde a dónde va el pedido. Ya recogido, solo importa a dónde se lleva. */
function Ruta({ order, recogido }) {
  return (
    <ol className="ruta">
      {!recogido && <li><Icono nombre="tienda" /><div><small>Recoger en</small><strong>{order.restaurant_address || order.restaurant_name || 'El local'}</strong></div></li>}
      <li><Icono nombre="ubicacion" /><div><small>Llevar a</small><strong>{order.street}, {order.city}</strong>{order.reference && <span>{order.reference}</span>}</div></li>
    </ol>
  );
}

export default Ruta;
