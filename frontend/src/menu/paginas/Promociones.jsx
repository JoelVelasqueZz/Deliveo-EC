import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import couponService from '../api/cupones';
import Cupon from '../componentes/Cupon';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import { copiarTexto } from '../../compartido/utilidades/navegador';

// Cuándo se podrá usar un cupón que hoy no está disponible
const getNextAvailableText = (coupon) => {
  if (coupon.is_available_today) return null;
  const today = new Date().getDay();
  const daysUntil = (day) => ((day - today + 7) % 7) || 7;
  const inDays = (n) => `en ${n} ${n === 1 ? 'día' : 'días'}`;

  if (coupon.day_of_week !== null) {
    const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    return `Vuelve el ${days[coupon.day_of_week]}, ${inDays(daysUntil(coupon.day_of_week))}`;
  }
  return coupon.is_weekend_only ? `Vuelve el fin de semana, ${inDays(daysUntil(6))}` : null;
};

function Promociones() {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadCoupons = async () => {
      try {
        // Ya viene categorizado del backend con is_available_today y is_exhausted
        const data = await couponService.getAvailableCoupons();
        setCoupons((data.coupons || []).map((coupon) => ({
          ...coupon,
          nextAvailableText: getNextAvailableText(coupon)
        })));
      } catch (error) {
        console.error('❌ Error al cargar cupones:', error?.message);
        setError('No se pudieron cargar las promociones. Recarga la página para intentarlo de nuevo');
      } finally {
        setLoading(false);
      }
    };

    loadCoupons();
  }, []);

  const copyCode = async (code) => {
    if (!await copiarTexto(code)) return;
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const getValidityText = (coupon) => {
    if (coupon.day_of_week !== null) {
      const days = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
      return `Válido solo los ${days[coupon.day_of_week]}`;
    }
    if (coupon.is_weekend_only) return 'Válido solo fines de semana';
    if (coupon.trigger_type === 'first_purchase') return 'Solo primera compra';
    return 'Válido todos los días';
  };

  if (loading) return <Cargando texto="Cargando promociones..." />;

  const veces = (n) => `${n} ${n === 1 ? 'vez' : 'veces'}`;
  const quedan = (c) => c.uses_remaining > 0 && c.uses_remaining < 10 && `Te ${c.uses_remaining === 1 ? 'queda 1 uso' : `quedan ${c.uses_remaining} usos`}`;
  const usado = (c) => c.times_used > 0 && `Ya lo usaste ${veces(c.times_used)}`;
  const grupos = [
    ['Para usar hoy', coupons.filter((c) => c.is_available_today && !c.is_exhausted), (c) => [getValidityText(c), c.min_amount && `Compra mínima de $${c.min_amount}`, quedan(c), usado(c)]],
    ['Otros días', coupons.filter((c) => !c.is_available_today && !c.is_exhausted), (c) => ['No disponible hoy', getValidityText(c), c.nextAvailableText, quedan(c), usado(c)]],
    ['Ya usados', coupons.filter((c) => c.is_exhausted), (c) => [`Lo usaste ${c.times_used} de ${veces(c.max_uses_per_user)}`, 'No podrás usarlo de nuevo']]
  ];

  return (
    <div className="pagina contenedor">
      <header className="pagina-cabeza">
        <div>
          <h1>Promociones</h1>
          <p>Copia el código y escríbelo al pagar</p>
        </div>
      </header>

      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {coupons.length === 0 && !error && <Vacio icono="cupon" titulo="No hay promociones en este momento" />}

      {grupos.filter(([, suyos]) => suyos.length > 0).map(([titulo, suyos, detalles], i) => (
        <section key={titulo} className="cupones">
          <h2>{titulo}</h2>
          <div>
            {suyos.map((coupon) => (
              <Cupon key={coupon.id} cupon={coupon} detalles={detalles(coupon)} apagado={i > 0} copiado={copiedCode === coupon.code} onCopiar={i < 2 ? () => copyCode(coupon.code) : null}>
                {i === 0 && <Link to={coupon.restaurant_id ? `/restaurants/${coupon.restaurant_id}` : '/menu'} className="btn btn-primary btn-sm">Usar ahora</Link>}
              </Cupon>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default Promociones;
