import { useState, useRef } from 'react';
import {
  validateCardNumber,
  getCardType,
  validateExpiry,
  validateCVV,
  formatCardNumber
} from '../utilidades/validar-tarjeta';
import Mensaje from '../../compartido/componentes/Mensaje';
import './FormularioTarjeta.css';

/** La tarjeta dibujada: se llena mientras se escribe. */
const DibujoTarjeta = ({ number, name, expiry, cvc, focused, cardType }) => (
  <div className="tarjeta-dibujo" aria-hidden="true">
    <span>{cardType !== 'unknown' ? cardType.toUpperCase() : 'TARJETA'}</span>
    <p>{number ? formatCardNumber(number) : '•••• •••• •••• ••••'}</p>
    <div>
      <span>{name || 'NOMBRE COMPLETO'}</span>
      <span>{focused === 'cvc' ? `CVV ${cvc || '•••'}` : expiry || 'MM/AA'}</span>
    </div>
  </div>
);

const FormularioTarjeta = ({ onPay, amount }) => {
  const [cardData, setCardData] = useState({
    number: '',
    name: '',
    expiry: '',
    cvc: '',
    focus: ''
  });

  const [errors, setErrors] = useState({});
  const [processing, setProcessing] = useState(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    let formattedValue = value;

    if (name === 'number') {
      // Solo números, máximo 16 dígitos
      formattedValue = value.replace(/\D/g, '').slice(0, 16);
    } else if (name === 'expiry') {
      // Formato MM/YY
      formattedValue = value.replace(/\D/g, '').slice(0, 4);
      if (formattedValue.length >= 2) {
        formattedValue = formattedValue.slice(0, 2) + '/' + formattedValue.slice(2);
      }
    } else if (name === 'cvc') {
      // Solo números, 3 o 4 dígitos
      const cardType = getCardType(cardData.number);
      const maxLength = cardType === 'amex' ? 4 : 3;
      formattedValue = value.replace(/\D/g, '').slice(0, maxLength);
    } else if (name === 'name') {
      // Solo letras y espacios
      formattedValue = value.replace(/[^\p{L}\s'.-]/gu, '').toUpperCase();
    }

    setCardData({ ...cardData, [name]: formattedValue });
    setErrors({ ...errors, [name]: '' });
  };

  const handleInputFocus = (e) => {
    setCardData({ ...cardData, focus: e.target.name === 'cvc' ? 'cvc' : e.target.name });
  };

  const validateForm = () => {
    const newErrors = {};

    // Validar número
    if (!validateCardNumber(cardData.number)) {
      newErrors.number = 'Número de tarjeta inválido';
    }

    // Validar nombre
    if (!cardData.name.trim()) {
      newErrors.name = 'Nombre es requerido';
    } else if (cardData.name.trim().length < 3) {
      newErrors.name = 'Nombre debe tener al menos 3 caracteres';
    }

    // Validar expiración
    const [month, year] = cardData.expiry.split('/');
    if (!month || !year || !validateExpiry(month, year)) {
      newErrors.expiry = 'Fecha de expiración inválida';
    }

    // Validar CVV
    const cardType = getCardType(cardData.number);
    if (!validateCVV(cardData.cvc, cardType)) {
      newErrors.cvc = `CVV debe tener ${cardType === 'amex' ? 4 : 3} dígitos`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const enviando = useRef(false); // el estado llega tarde a un doble clic

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (enviando.current || !validateForm()) {
      return;
    }

    enviando.current = true;
    setProcessing(true);
    const [month, year] = cardData.expiry.split('/');
    try {
      // El número completo y el CVV no salen del navegador
      await onPay({
        cardType: getCardType(cardData.number),
        lastFour: cardData.number.slice(-4),
        cardholderName: cardData.name.trim(),
        expiryMonth: month,
        expiryYear: '20' + year
      });
    } catch (error) {
      setErrors({ submit: error.response?.data?.error || error.message || 'Error al procesar el pago' });
      setProcessing(false);
      enviando.current = false;
    }
  };

  const cardType = getCardType(cardData.number);

  const campo = (nombre, etiqueta, opciones) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`t-${nombre}`}>{etiqueta}</label>
      <input id={`t-${nombre}`} type="text" name={nombre} value={nombre === 'number' ? formatCardNumber(cardData.number) : cardData[nombre]} onChange={handleInputChange} onFocus={handleInputFocus}
        className="form-input" aria-invalid={Boolean(errors[nombre])} aria-describedby={errors[nombre] ? `t-${nombre}-error` : undefined} {...opciones} />
      {errors[nombre] && <span id={`t-${nombre}-error`} className="field-error">{errors[nombre]}</span>}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="tarjeta-form">
      <DibujoTarjeta number={cardData.number} name={cardData.name} expiry={cardData.expiry} cvc={cardData.cvc} focused={cardData.focus} cardType={cardType} />
      <div>
        {campo('number', 'Número de tarjeta', { inputMode: 'numeric', placeholder: '1234 5678 9012 3456', maxLength: 19 })}
        {campo('name', 'Nombre del titular', { placeholder: 'Como aparece en la tarjeta' })}
        <div className="form-row">
          {campo('expiry', 'Fecha de expiración', { inputMode: 'numeric', placeholder: 'MM/AA', maxLength: 5 })}
          {campo('cvc', 'CVV', { inputMode: 'numeric', placeholder: cardType === 'amex' ? '1234' : '123', maxLength: cardType === 'amex' ? 4 : 3 })}
        </div>
        {errors.submit && <Mensaje tipo="error">{errors.submit}</Mensaje>}
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={processing}>{processing ? 'Procesando...' : `Pagar $${amount.toFixed(2)}`}</button>
        <details className="tarjeta-pruebas">
          <summary>Tarjetas de prueba</summary>
          <p>El pago es simulado: no uses una tarjeta real.</p>
          <ul>
            <li>Visa: 4111 1111 1111 1111</li>
            <li>Mastercard: 5500 0000 0000 0004</li>
            <li>Amex: 3400 0000 0000 009</li>
            <li>Siempre rechazada: 4000 0000 0000 0002</li>
          </ul>
        </details>
      </div>
    </form>
  );
};

export default FormularioTarjeta;
