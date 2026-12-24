import { useState, useEffect, useRef } from 'react';
import cardService from '../../cuenta/api/tarjetas';
import FormularioTarjeta from './FormularioTarjeta';

const estaVencida = (card) => new Date(card.expiry_year, card.expiry_month, 1) <= new Date();

/**
 * Pago con tarjeta guardada o nueva. Lo usan el checkout y el detalle del pedido.
 * onPay recibe { card_id } o { last_four } y lanza un error si el pago no se aprueba.
 */
const PagoTarjeta = ({ amount, onPay, onDone }) => {
  const [savedCards, setSavedCards] = useState([]);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [useNewCard, setUseNewCard] = useState(false);
  const [saveCardForFuture, setSaveCardForFuture] = useState(false);
  const [cvv, setCvv] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadCards = async () => {
      try {
        const data = await cardService.getCards();
        const cards = data.cards || [];
        const usable = cards.filter((card) => !estaVencida(card));
        setSavedCards(cards);
        setSelectedCardId((usable.find((card) => card.is_default) || usable[0])?.id || null);
        setUseNewCard(usable.length === 0);
      } catch (err) {
        console.error('Error cargando tarjetas:', err?.message);
        setUseNewCard(true);
      }
    };
    loadCards();
  }, []);

  const enviando = useRef(false); // el estado llega tarde a un doble clic

  const payWithSavedCard = async () => {
    if (enviando.current) return;
    enviando.current = true;
    setError('');
    setProcessing(true);
    try {
      await onPay({ card_id: selectedCardId });
      onDone();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Error al procesar el pago');
      setProcessing(false);
      enviando.current = false;
    }
  };

  const payWithNewCard = async (info) => {
    await onPay({ last_four: info.lastFour });
    if (saveCardForFuture) {
      try {
        await cardService.saveCard({
          card_type: info.cardType,
          last_four_digits: info.lastFour,
          cardholder_name: info.cardholderName,
          expiry_month: parseInt(info.expiryMonth),
          expiry_year: parseInt(info.expiryYear)
        });
      } catch (err) {
        // El pago ya está hecho: no guardar la tarjeta no lo cambia
        console.error('No se pudo guardar la tarjeta:', err?.message);
      }
    }
    onDone();
  };

  const selectedCard = savedCards.find((card) => card.id === selectedCardId);
  const cvvLength = selectedCard?.card_type === 'amex' ? 4 : 3;

  return (
    <div className="payment-form-container">
      {savedCards.length > 0 && (
        <div className="saved-cards-section">
          <div className="payment-method-toggle">
            <button type="button" className={!useNewCard ? 'active' : ''} onClick={() => setUseNewCard(false)} disabled={processing}>
              📋 Usar Tarjeta Guardada
            </button>
            <button type="button" className={useNewCard ? 'active' : ''} onClick={() => setUseNewCard(true)} disabled={processing}>
              ➕ Nueva Tarjeta
            </button>
          </div>

          {!useNewCard && (
            <div className="saved-cards-list">
              {savedCards.map((card) => (
                <div
                  key={card.id}
                  className={`saved-card-option ${selectedCardId === card.id ? 'selected' : ''}`}
                  onClick={() => !estaVencida(card) && setSelectedCardId(card.id)}
                  style={estaVencida(card) ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                >
                  <div className="card-radio">
                    <input
                      type="radio"
                      name="saved-card"
                      checked={selectedCardId === card.id}
                      disabled={estaVencida(card)}
                      onChange={() => setSelectedCardId(card.id)}
                    />
                  </div>
                  <div className="card-details">
                    <div className="card-header">
                      <span className="card-type">💳 {card.card_type.toUpperCase()}</span>
                      {card.is_default && <span className="default-badge-small">⭐ Predeterminada</span>}
                    </div>
                    <div className="card-number">•••• •••• •••• {card.last_four_digits}</div>
                    <div className="card-info-row">
                      <span>{card.cardholder_name}</span>
                      <span>
                        {estaVencida(card) ? 'Vencida: ' : 'Exp: '}
                        {String(card.expiry_month).padStart(2, '0')}/{card.expiry_year}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              {/* CVV requerido incluso con tarjeta guardada */}
              <div className="cvv-required">
                <label htmlFor="saved-card-cvv">Código de Seguridad (CVV) *</label>
                <input
                  id="saved-card-cvv"
                  type="text"
                  inputMode="numeric"
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, cvvLength))}
                  placeholder={cvvLength === 4 ? '1234' : '123'}
                />
                <small>Por seguridad, ingresa el CVV de tu tarjeta</small>
              </div>

              {error && <div className="error-banner">❌ {error}</div>}

              <button
                type="button"
                className="pay-button"
                disabled={!selectedCard || cvv.length !== cvvLength || processing}
                onClick={payWithSavedCard}
              >
                {processing ? 'Procesando...' : `Pagar $${amount.toFixed(2)}`}
              </button>
            </div>
          )}
        </div>
      )}

      {(useNewCard || savedCards.length === 0) && (
        <div className="new-card-form">
          <FormularioTarjeta amount={amount} onPay={payWithNewCard} />
          <div className="save-card-checkbox">
            <input
              type="checkbox"
              id="saveCard"
              checked={saveCardForFuture}
              onChange={(e) => setSaveCardForFuture(e.target.checked)}
            />
            <label htmlFor="saveCard">💾 Guardar esta tarjeta para futuros pedidos</label>
          </div>
        </div>
      )}
    </div>
  );
};

export default PagoTarjeta;
