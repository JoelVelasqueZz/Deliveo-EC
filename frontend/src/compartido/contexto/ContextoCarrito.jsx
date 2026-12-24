import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useAuth } from './ContextoAutenticacion';

const ContextoCarrito = createContext();

export const MAX_POR_PRODUCTO = 50; // el mismo límite que aplica el servidor

export const useCart = () => {
  const context = useContext(ContextoCarrito);
  if (!context) {
    throw new Error('useCart debe ser usado dentro de CartProvider');
  }
  return context;
};

const VACIO = { owner: null, items: [] };

const leerCarrito = () => {
  try {
    const guardado = JSON.parse(localStorage.getItem('cart'));
    const items = Array.isArray(guardado) ? guardado : guardado?.items; // antes se guardaba solo la lista
    return Array.isArray(items) ? { owner: guardado.owner || null, items } : VACIO;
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

  // Agregar producto al carrito
  const addToCart = (product, quantity = 1, extras = []) => {
    const cartItemId = crypto.randomUUID();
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
    addToCart,
    updateQuantity,
    removeFromCart,
    clearCart,
    getCartTotal,
    getItemCount
  };

  return <ContextoCarrito.Provider value={value}>{children}</ContextoCarrito.Provider>;
};
