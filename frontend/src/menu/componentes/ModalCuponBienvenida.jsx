import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import couponService from '../api/cupones';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import Ventana from '../../compartido/componentes/Ventana';
import { copiarTexto } from '../../compartido/utilidades/navegador';
import Cupon from './Cupon';

function ModalCuponBienvenida({ isOpen, onClose }) {
  const [firstPurchaseCoupon, setFirstPurchaseCoupon] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    if (isOpen && user) {
      loadFirstPurchaseCoupon();
    }
  }, [isOpen, user]);

  const loadFirstPurchaseCoupon = async () => {
    try {
      const data = await couponService.getAvailableCoupons();
      // Buscar cupón de primera compra
      const firstPurchase = data.coupons?.find(
        (c) => c.trigger_type === 'first_purchase' && !c.is_exhausted
      );
      setFirstPurchaseCoupon(firstPurchase);
    } catch (err) {
      console.error('Error al cargar cupón de bienvenida:', err);
    }
  };

  const handleCopyCode = async () => {
    if (firstPurchaseCoupon && await copiarTexto(firstPurchaseCoupon.code)) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleClose = () => {
    // Marcar que el usuario ya vio el modal
    if (user) {
      localStorage.setItem(`welcome_coupon_seen_${user.id}`, 'true');
    }
    onClose();
  };

  if (!isOpen || !firstPurchaseCoupon) {
    return null;
  }

  const c = firstPurchaseCoupon;
  return (
    <Ventana titulo="Tu primer pedido, con descuento" className="bienvenida" onCerrar={handleClose}
      pie={(
        <>
          <Link to="/promociones" onClick={handleClose} className="btn btn-outline">Ver promociones</Link>
          <Link to="/menu" onClick={handleClose} className="btn btn-primary">Ver restaurantes</Link>
        </>
      )}>
      <p className="form-hint">Gracias por crear tu cuenta. Escribe este código al pagar.</p>
      <Cupon cupon={c} copiado={copiedCode} onCopiar={handleCopyCode}
        detalles={[c.min_amount && `Compra mínima de $${c.min_amount}`, c.max_discount && c.type === 'percentage' && `Descuento máximo de $${c.max_discount}`, c.valid_until && `Válido hasta el ${new Date(c.valid_until).toLocaleDateString('es-ES')}`]} />
    </Ventana>
  );
}

export default ModalCuponBienvenida;
