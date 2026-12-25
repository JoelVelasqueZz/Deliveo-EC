import { useState, useEffect, useReducer } from 'react';
import { useCart } from '../../compartido/contexto/ContextoCarrito';
import { orderService } from '../../pedidos/api/pedidos';
import { mensajeDe } from '../../compartido/utilidades/formato';

export const lineasDe = (cartItems) => cartItems.map((item) => ({
  product_id: item.id, quantity: item.quantity, extras: (item.extras || []).map((e) => e.id)
}));

/**
 * Lo que costaría el carrito con estas opciones. Lo calcula el servidor, con las mismas reglas con las que cobra:
 * aquí no se suma nada. Mientras se actualiza se conserva el anterior y "loading" es verdadero.
 */
export const useCotizacion = (opciones = {}) => {
  const { cartItems, syncPrices } = useCart();
  const [resultado, setResultado] = useState({ clave: null, quote: null, error: '', unavailable: [] });
  const [cambios, setCambios] = useState([]);
  const [vuelta, refrescar] = useReducer((n) => n + 1, 0);
  const clave = cartItems.length > 0 ? JSON.stringify({ items: lineasDe(cartItems), ...opciones }) : null;

  useEffect(() => {
    if (!clave) return undefined;
    let vigente = true; // ignora la respuesta de lo que ya se cambió
    const espera = setTimeout(async () => {
      try {
        const quote = await orderService.getQuote(JSON.parse(clave));
        if (!vigente) return;
        setResultado({ clave, quote, error: '', unavailable: [] });
        // El carrito guarda el precio de cuando se agregó: si cambió, se corrige y se avisa
        const nuevos = syncPrices(quote.items);
        if (nuevos.length > 0) setCambios(nuevos);
      } catch (err) {
        console.error('Error al calcular el total:', err?.message);
        if (vigente) setResultado({ clave, quote: null, error: mensajeDe(err, 'No pudimos calcular el total. Inténtalo de nuevo en un momento.'), unavailable: err.response?.data?.unavailable ?? [] });
      }
    }, 150);
    return () => { vigente = false; clearTimeout(espera); };
    // syncPrices solo usa el carrito de este mismo dibujo, que ya está en la clave
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, vuelta]);

  const alDia = resultado.clave === clave;
  return { quote: resultado.quote, error: alDia ? resultado.error : '', unavailable: alDia ? resultado.unavailable : [], loading: !alDia, cambios, refrescar };
};
