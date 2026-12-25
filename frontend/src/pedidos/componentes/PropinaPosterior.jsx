import { useState } from 'react';
import PagoTarjeta from '../../pago/componentes/PagoTarjeta';
import Mensaje from '../../compartido/componentes/Mensaje';
import SelectorPropina from '../../pago/componentes/SelectorPropina';
import { paymentService } from '../../pago/api/pagos';
import { dinero } from '../../compartido/utilidades/formato';

const DIAS = 7;

/** Propina con tarjeta después de la entrega: una por pedido, y solo si no se dejó al pagar. */
function PropinaPosterior({ order, onPagada }) {
  const [monto, setMonto] = useState(0);
  const [hecha, setHecha] = useState(false);
  const aTiempo = order.delivered_at && Date.now() - new Date(order.delivered_at) < DIAS * 86400000;
  const puede = order.status === 'delivered' && order.fulfillment === 'delivery' && aTiempo && Number(order.tip_amount) === 0 && Number(order.tip_after_amount) === 0;
  if (hecha) return <Mensaje tipo="success"><p>¡Gracias! Tu propina de {dinero(monto)} es toda para {order.delivery_person_name || 'el repartidor'}.</p></Mensaje>;
  if (!puede) return null;
  return (
    <section className="caja">
      <h2>¿Quieres dejar propina?</h2>
      <p className="form-hint">Es toda para {order.delivery_person_name || 'el repartidor'}. Puedes dejarla hasta {DIAS} días después de la entrega, con tarjeta.</p>
      <SelectorPropina valor={monto} onCambiar={setMonto} conCero={false} />
      {monto > 0 && (
        <PagoTarjeta amount={monto} onPay={(card) => paymentService.tip({ order_id: order.id, amount: monto, ...card })} onDone={() => { setHecha(true); onPagada(); }} />
      )}
    </section>
  );
}

export default PropinaPosterior;
