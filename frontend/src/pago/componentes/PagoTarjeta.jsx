import { useState, useEffect, useRef } from 'react';
import cardService from '../../cuenta/api/tarjetas';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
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
    <div>
      {savedCards.length > 0 && (
        <div className="fichas tarjeta-modo">
          <button type="button" className={`ficha ${useNewCard ? '' : 'active'}`} aria-pressed={!useNewCard} onClick={() => setUseNewCard(false)} disabled={processing}>Tarjeta guardada</button>
          <button type="button" className={`ficha ${useNewCard ? 'active' : ''}`} aria-pressed={useNewCard} onClick={() => setUseNewCard(true)} disabled={processing}>Otra tarjeta</button>
        </div>
      )}

      {savedCards.length > 0 && !useNewCard && (
        <>
          <div className="tarjeta-guardadas" role="radiogroup" aria-label="Tarjeta guardada">
            {savedCards.map((card) => (
              <label key={card.id} className={`opcion ${selectedCardId === card.id ? 'active' : ''} ${estaVencida(card) ? 'disabled' : ''}`}>
                <input type="radio" name="saved-card" checked={selectedCardId === card.id} disabled={estaVencida(card)} onChange={() => setSelectedCardId(card.id)} />
                <Icono nombre="tarjeta" />
                <span>
                  <strong>{card.card_type.toUpperCase()} •••• {card.last_four_digits}</strong>
                  <small>{card.cardholder_name}, {estaVencida(card) ? 'venció en' : 'vence en'} {String(card.expiry_month).padStart(2, '0')}/{card.expiry_year}</small>
                </span>
                {card.is_default && <span className="badge">Principal</span>}
              </label>
            ))}
          </div>
          {/* CVV requerido incluso con tarjeta guardada */}
          <div className="form-group">
            <label className="form-label" htmlFor="saved-card-cvv">Código de seguridad (CVV)</label>
            <input id="saved-card-cvv" className="form-input" type="text" inputMode="numeric" value={cvv} onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, cvvLength))} placeholder={cvvLength === 4 ? '1234' : '123'} />
          </div>
          {error && <Mensaje tipo="error">{error}</Mensaje>}
          <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!selectedCard || cvv.length !== cvvLength || processing} onClick={payWithSavedCard}>
            {processing ? 'Procesando...' : `Pagar $${amount.toFixed(2)}`}
          </button>
        </>
      )}

      {(useNewCard || savedCards.length === 0) && (
        <>
          <FormularioTarjeta amount={amount} onPay={payWithNewCard} />
          <label className="casilla tarjeta-recordar"><input type="checkbox" checked={saveCardForFuture} onChange={(e) => setSaveCardForFuture(e.target.checked)} /> Guardar esta tarjeta para futuros pedidos</label>
        </>
      )}
    </div>
  );
};

export default PagoTarjeta;
