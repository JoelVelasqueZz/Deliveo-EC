import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useAuth } from './ContextoAutenticacion';
import ModalConfirmacion from '../componentes/ModalConfirmacion';
import { nuevoId } from '../utilidades/navegador';

const ContextoCarrito = createContext();

export const MAX_POR_PRODUCTO = 50; // el mismo límite que aplica el servidor

export const useCart = () => {
  const context = useContext(ContextoCarrito);
  if (!context) {
    throw new Error('useCart debe ser usado dentro de CartProvider');
  }
  return context;
};

const VACIO = { owner: null, items: [] }; // todos los productos son del mismo restaurante

const leerCarrito = () => {
  try {
    const guardado = JSON.parse(localStorage.getItem('cart'));
    const items = guardado?.items;
    // Un carrito guardado antes de que hubiera varios restaurantes no dice de cuál es: se empieza de cero
    return Array.isArray(items) && items.every((item) => item.restaurant_id) ? { owner: guardado.owner || null, items } : VACIO;
  } catch {
    return VACIO;
  }
};

const limitar = (cantidad) => Math.min(cantidad, MAX_POR_PRODUCTO);
const claveExtras = (extras) => (extras || []).map((extra) => extra.id).sort().join();

export const CartProvider = ({ children }) => {
  const { user } = useAuth();
  const userId = user?.id || null;
  const [cart, setCart] = useState(leerCarrito);
  const [porVaciar, setPorVaciar] = useState(null); // lo que se quiso agregar siendo de otro restaurante
  const previousUser = useRef(userId);

  // El carrito es de quien lo llenó: se vacía al cerrar sesión o si entra otra persona
  useEffect(() => {
    const cerroSesion = previousUser.current && !userId;
    previousUser.current = userId;
    setCart((prev) => {
      if (cerroSesion) return VACIO;
      if (userId && prev.owner !== userId) return { owner: userId, items: prev.owner ? [] : prev.items };
      return prev;
    });
  }, [userId]);

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(cart));
  }, [cart]);

  const cartItems = cart.items;
  const setCartItems = (cambiar) => setCart((prev) => ({ ...prev, items: cambiar(prev.items) }));

  const restaurant = cartItems[0] ? { id: cartItems[0].restaurant_id, name: cartItems[0].restaurant_name } : null;

  /** Agrega un producto. Si el carrito es de otro restaurante, pregunta antes de vaciarlo. Devuelve si se agregó. */
  const addToCart = (product, quantity = 1, extras = []) => {
    if (restaurant && restaurant.id !== product.restaurant_id) {
      return new Promise((responder) => setPorVaciar({ product, quantity, extras, responder }));
    }
    agregar(product, quantity, extras);
    return Promise.resolve(true);
  };

  const responderVaciar = (vaciar) => {
    const { product, quantity, extras, responder } = porVaciar;
    if (vaciar) {
      clearCart();
      agregar(product, quantity, extras);
    }
    setPorVaciar(null);
    responder(vaciar);
  };

  const agregar = (product, quantity, extras) => {
    const cartItemId = nuevoId();
    setCartItems((prevItems) => {
      const esElMismo = (item) => item.id === product.id && claveExtras(item.extras) === claveExtras(extras);
      if (prevItems.some(esElMismo)) {
        return prevItems.map((item) => (esElMismo(item) ? { ...item, quantity: limitar(item.quantity + quantity) } : item));
      }
      return [...prevItems, { ...product, quantity: limitar(quantity), extras, cartItemId }];
    });
  };

  // Actualizar cantidad
  const updateQuantity = (cartItemId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return;
    }
    setCartItems((prevItems) =>
      prevItems.map((item) => (item.cartItemId === cartItemId ? { ...item, quantity: limitar(quantity) } : item))
    );
  };

  // Eliminar del carrito
  const removeFromCart = (cartItemId) => {
    setCartItems((prevItems) => prevItems.filter((item) => item.cartItemId !== cartItemId));
  };

  // Limpiar carrito
  const clearCart = () => setCartItems(() => []);

  /** Corrige los precios guardados con los que acaba de dar el servidor. Devuelve los que cambiaron. */
  const syncPrices = (actuales) => {
    const unidad = (item) => parseFloat(item.price) + (item.extras || []).reduce((suma, e) => suma + parseFloat(e.price), 0);
    if (actuales.length !== cartItems.length || actuales.some((a, i) => a.product_id !== cartItems[i].id)) return [];
    const cambiados = cartItems.map((item, i) => ({ cartItemId: item.cartItemId, name: item.name, antes: unidad(item), ahora: unidad(actuales[i]), nuevo: actuales[i] }))
      .filter((c) => c.antes.toFixed(2) !== c.ahora.toFixed(2));
    if (cambiados.length > 0) {
      setCartItems((prev) => prev.map((item) => {
        const c = cambiados.find((x) => x.cartItemId === item.cartItemId);
        return c ? { ...item, price: c.nuevo.price, extras: c.nuevo.extras } : item;
      }));
    }
    return cambiados;
  };

  /** Pone estos productos en lugar de lo que haya. Lo usa "Pedir de nuevo". */
  const replaceCart = (items) => setCartItems(() => items.map((item) => ({ ...item, cartItemId: nuevoId() })));

  // Calcular totales
  const getCartTotal = () => {
    return cartItems.reduce((total, item) => {
      const itemPrice = parseFloat(item.price);
      const extrasPrice = item.extras?.reduce(
        (sum, extra) => sum + parseFloat(extra.price),
        0
      ) || 0;
      return total + (itemPrice + extrasPrice) * item.quantity;
    }, 0);
  };

  const getItemCount = () => {
    return cartItems.reduce((count, item) => count + item.quantity, 0);
  };

  const value = {
    cartItems,
    restaurant,
    canOrder: !user || ['customer', 'admin'].includes(user.role),
    addToCart,
    replaceCart,
    syncPrices,
    updateQuantity,
    removeFromCart,
    clearCart,
    getCartTotal,
    getItemCount
  };

  return (
    <ContextoCarrito.Provider value={value}>
      {children}
      {porVaciar && (
        <ModalConfirmacion titulo="¿Vaciar tu carrito?" confirmar="Vaciar y agregar" cancelar="No, dejarlo igual"
          onConfirmar={() => responderVaciar(true)} onCancelar={() => responderVaciar(false)}>
          <p>Tienes productos de <strong>{restaurant?.name}</strong>. Cada pedido es de un solo restaurante: para agregar <strong>{porVaciar.product.name}</strong> hay que vaciar el carrito.</p>
        </ModalConfirmacion>
      )}
    </ContextoCarrito.Provider>
  );
};
