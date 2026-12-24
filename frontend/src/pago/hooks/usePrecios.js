import { useState, useEffect } from 'react';
import { orderService } from '../../pedidos/api/pedidos';

const centavos = (valor) => Math.round((valor + Number.EPSILON) * 100) / 100;

// El IVA y el envío los decide el servidor. Aquí solo se muestran, con el mismo redondeo.
export const usePrecios = () => {
  const [pricing, setPricing] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    orderService.getPricing()
      .then(setPricing)
      .catch((err) => {
        console.error('Error al cargar los precios de envío:', err?.message);
        setError('No pudimos calcular el total. Recarga la página para intentarlo de nuevo.');
      });
  }, []);

  const calculateTotals = (rawSubtotal, discount = 0, freeShipping = false) => {
    if (!pricing) return null;
    const subtotal = centavos(rawSubtotal);
    const base = centavos(subtotal - discount);
    const delivery_fee = freeShipping ? 0 : pricing.delivery_fee;
    const tax = centavos(base * pricing.tax_rate);
    return { subtotal, delivery_fee, tax, total: centavos(base + delivery_fee + tax), taxLabel: `IVA (${Math.round(pricing.tax_rate * 100)}%)` };
  };

  return { calculateTotals, error };
};
