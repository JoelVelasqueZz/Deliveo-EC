import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import couponService from '../api/cupones';
import './Promociones.css';

// Cuándo se podrá usar un cupón que hoy no está disponible
const getNextAvailableText = (coupon) => {
  if (coupon.is_available_today) return null;
  const today = new Date().getDay();
  const daysUntil = (day) => ((day - today + 7) % 7) || 7;
  const inDays = (n) => `en ${n} ${n === 1 ? 'día' : 'días'}`;

  if (coupon.day_of_week !== null) {
    const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return `Próximo ${days[coupon.day_of_week]}: ${inDays(daysUntil(coupon.day_of_week))}`;
  }
  return coupon.is_weekend_only ? `Próximo fin de semana: ${inDays(daysUntil(6))}` : null;
};

function Promociones() {
  const navigate = useNavigate();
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

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const getDiscountText = (coupon) => {
    if (coupon.type === 'percentage') {
      return `${coupon.value}% OFF`;
    } else if (coupon.type === 'fixed') {
      return `$${coupon.value} OFF`;
    } else if (coupon.type === 'free_shipping') {
      return 'Envío Gratis';
    }
  };

  const getValidityText = (coupon) => {
    if (coupon.day_of_week !== null) {
      const days = ['Domingos', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábados'];
      return `Válido solo los ${days[coupon.day_of_week]}`;
    }
    if (coupon.is_weekend_only) {
      return 'Válido solo fines de semana';
    }
    if (coupon.trigger_type === 'first_purchase') {
      return 'Solo primera compra';
    }
    return 'Válido todos los días';
  };

  if (loading) {
    return (
      <div className="promociones-page">
        <div className="loading">Cargando promociones...</div>
      </div>
    );
  }

  const availableNow = coupons.filter(c => c.is_available_today && !c.is_exhausted);
  const comingSoon = coupons.filter(c => !c.is_available_today && !c.is_exhausted);
  const exhausted = coupons.filter(c => c.is_exhausted);

  return (
    <div className="promociones-page">
      <div className="promociones-container">
        <div className="promociones-header">
          <h1>🎟️ Promociones</h1>
          <p>Aprovecha nuestras ofertas exclusivas</p>
        </div>

        {coupons.length === 0 ? (
          <div className="no-coupons">
            <p>{error || 'No hay promociones disponibles en este momento'}</p>
          </div>
        ) : (
          <>
            {/* SECCIÓN 1: Disponibles AHORA */}
            {availableNow.length > 0 && (
              <div className="coupons-section">
                <h2 className="section-title">
                  <span className="available-badge">✅ Disponibles Ahora</span>
                </h2>
                <div className="coupons-grid">
                  {availableNow.map((coupon) => (
                    <div key={coupon.id} className="coupon-card available">
                      <div className="coupon-badge available-badge-card">
                        {getDiscountText(coupon)}
                      </div>

                      {/* Badge de usos restantes */}
                      {coupon.uses_remaining > 0 && coupon.uses_remaining < 10 && (
                        <div className="uses-badge">
                          {coupon.uses_remaining} {coupon.uses_remaining === 1 ? 'uso restante' : 'usos restantes'}
                        </div>
                      )}

                      <h3>{coupon.name}</h3>
                      <p className="coupon-owner">{coupon.restaurant_name ? `🏪 Solo en ${coupon.restaurant_name}` : coupon.is_personal ? '🎁 Solo para ti' : '🌎 En todos los restaurantes'}</p>
                      <p className="coupon-description">{coupon.description}</p>

                      <div className="coupon-code-section">
                        <div className="code-label">Código:</div>
                        <div className="code-box">
                          <span className="code">{coupon.code}</span>
                          <button
                            onClick={() => copyCode(coupon.code)}
                            className={`copy-btn ${copiedCode === coupon.code ? 'copied' : ''}`}
                          >
                            {copiedCode === coupon.code ? '✓ Copiado' : '📋 Copiar'}
                          </button>
                        </div>
                      </div>

                      <div className="coupon-details">
                        <div className="detail-item available-today">
                          ✅ {getValidityText(coupon)} - ¡Úsalo ahora!
                        </div>
                        {coupon.min_amount && (
                          <div className="detail-item">
                            💰 Compra mínima: ${coupon.min_amount}
                          </div>
                        )}
                        {coupon.times_used > 0 && (
                          <div className="detail-item">
                            📊 Ya lo usaste {coupon.times_used} {coupon.times_used === 1 ? 'vez' : 'veces'}
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => navigate(coupon.restaurant_id ? `/restaurants/${coupon.restaurant_id}` : '/menu')}
                        className="btn-use-coupon"
                      >
                        Usar Ahora →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SECCIÓN 2: Próximamente */}
            {comingSoon.length > 0 && (
              <div className="coupons-section">
                <h2 className="section-title">
                  <span className="upcoming-badge">📅 Próximamente</span>
                </h2>
                <div className="coupons-grid">
                  {comingSoon.map((coupon) => (
                    <div key={coupon.id} className="coupon-card upcoming">
                      <div className="coupon-badge upcoming-badge-card">
                        {getDiscountText(coupon)}
                      </div>

                      {/* Badge de usos restantes */}
                      {coupon.uses_remaining > 0 && coupon.uses_remaining < 10 && (
                        <div className="uses-badge-gray">
                          {coupon.uses_remaining} {coupon.uses_remaining === 1 ? 'uso restante' : 'usos restantes'}
                        </div>
                      )}

                      <h3>{coupon.name}</h3>
                      <p className="coupon-owner">{coupon.restaurant_name ? `🏪 Solo en ${coupon.restaurant_name}` : coupon.is_personal ? '🎁 Solo para ti' : '🌎 En todos los restaurantes'}</p>
                      <p className="coupon-description">{coupon.description}</p>

                      <div className="coupon-code-section">
                        <div className="code-label">Código:</div>
                        <div className="code-box disabled">
                          <span className="code">{coupon.code}</span>
                          <button
                            onClick={() => copyCode(coupon.code)}
                            className={`copy-btn ${copiedCode === coupon.code ? 'copied' : ''}`}
                          >
                            {copiedCode === coupon.code ? '✓ Copiado' : '📋 Copiar'}
                          </button>
                        </div>
                      </div>

                      <div className="coupon-details">
                        <div className="detail-item">
                          📅 {getValidityText(coupon)}
                        </div>
                        {coupon.nextAvailableText && (
                          <div className="detail-item next-available">
                            ⏰ {coupon.nextAvailableText}
                          </div>
                        )}
                        {coupon.times_used > 0 && (
                          <div className="detail-item">
                            📊 Ya lo usaste {coupon.times_used} {coupon.times_used === 1 ? 'vez' : 'veces'}
                          </div>
                        )}
                      </div>

                      <div className="upcoming-notice">
                        No disponible hoy{coupon.nextAvailableText && ` - ${coupon.nextAvailableText}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SECCIÓN 3: Ya Usados (Agotados) */}
            {exhausted.length > 0 && (
              <div className="coupons-section">
                <h2 className="section-title">
                  <span className="exhausted-badge">🚫 Ya Usados</span>
                </h2>
                <div className="coupons-grid">
                  {exhausted.map((coupon) => (
                    <div key={coupon.id} className="coupon-card exhausted">
                      <div className="coupon-badge exhausted-badge-card">
                        {getDiscountText(coupon)}
                      </div>

                      <div className="exhausted-overlay">
                        <span className="exhausted-text">AGOTADO</span>
                      </div>

                      <h3>{coupon.name}</h3>
                      <p className="coupon-owner">{coupon.restaurant_name ? `🏪 Solo en ${coupon.restaurant_name}` : coupon.is_personal ? '🎁 Solo para ti' : '🌎 En todos los restaurantes'}</p>
                      <p className="coupon-description">{coupon.description}</p>

                      <div className="coupon-code-section">
                        <div className="code-label">Código:</div>
                        <div className="code-box disabled">
                          <span className="code">{coupon.code}</span>
                        </div>
                      </div>

                      <div className="coupon-details">
                        <div className="detail-item exhausted-info">
                          🚫 Ya usaste este cupón {coupon.times_used}/{coupon.max_uses_per_user} veces
                        </div>
                        <div className="detail-item exhausted-info">
                          ⏰ No podrás usarlo de nuevo
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default Promociones;
