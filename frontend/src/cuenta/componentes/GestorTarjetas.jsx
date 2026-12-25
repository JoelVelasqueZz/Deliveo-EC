import { useState, useEffect } from 'react';
import cardService from '../api/tarjetas';
import Icono from '../../compartido/componentes/Icono';
import { avisar, preguntar } from '../../compartido/utilidades/avisos';
import { Campo } from './Acceso';

const GestorTarjetas = () => {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [formData, setFormData] = useState({
    card_type: 'visa',
    last_four_digits: '',
    cardholder_name: '',
    expiry_month: '',
    expiry_year: '',
    is_default: false
  });

  useEffect(() => {
    loadCards();
  }, []);

  const loadCards = async () => {
    try {
      setLoading(true);
      const data = await cardService.getCards();
      setCards(data.cards || []);
    } catch (error) {
      console.error('Error cargando tarjetas:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      await cardService.saveCard({
        ...formData,
        expiry_month: parseInt(formData.expiry_month),
        expiry_year: parseInt(formData.expiry_year)
      });

      avisar('Tarjeta guardada', 'bien');

      setShowForm(false);
      setFormData({
        card_type: 'visa',
        last_four_digits: '',
        cardholder_name: '',
        expiry_month: '',
        expiry_year: '',
        is_default: false
      });

      loadCards();
    } catch (error) {
      console.error('Error guardando tarjeta:', error);
      avisar(error.response?.data?.error || 'Error al guardar tarjeta');
    }
  };

  const handleSetDefault = async (cardId) => {
    try {
      await cardService.setDefault(cardId);
      avisar('Tarjeta principal cambiada', 'bien');
      loadCards();
    } catch (error) {
      console.error('Error:', error);
      avisar(error.response?.data?.error || 'Error al actualizar tarjeta');
    }
  };

  const handleDelete = async (cardId) => {
    if (!await preguntar('¿Eliminar esta tarjeta?', { confirmar: 'Eliminar', peligro: true })) return;

    try {
      await cardService.deleteCard(cardId);
      avisar('Tarjeta eliminada', 'bien');
      loadCards();
    } catch (error) {
      console.error('Error:', error);
      avisar(error.response?.data?.error || 'Error al eliminar tarjeta');
    }
  };

  const lista = (nombre, etiqueta, opciones) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`tarjeta-${nombre}`}>{etiqueta}</label>
      <select id={`tarjeta-${nombre}`} name={nombre} value={formData[nombre]} onChange={handleInputChange} required className="form-input">
        {opciones.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
      </select>
    </div>
  );
  const vence = (card) => `${String(card.expiry_month).padStart(2, '0')}/${card.expiry_year}`;

  return (
    <section className="caja">
      <div className="perfil-titulo">
        <h2>Tarjetas</h2>
        {!showForm && !loading && <button type="button" onClick={() => setShowForm(true)} className="btn btn-outline btn-sm"><Icono nombre="mas" /> Nueva tarjeta</button>}
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="perfil-form">
          <h3>Nueva tarjeta</h3>
          <div className="form-row">
            {lista('card_type', 'Tipo de tarjeta', [['visa', 'Visa'], ['mastercard', 'Mastercard'], ['amex', 'American Express'], ['discover', 'Discover']])}
            <Campo etiqueta="Últimos 4 dígitos" name="last_four_digits" value={formData.last_four_digits} onChange={handleInputChange} placeholder="1234" maxLength="4" pattern="[0-9]{4}" inputMode="numeric" required />
          </div>
          <Campo etiqueta="Nombre del titular" name="cardholder_name" value={formData.cardholder_name} onChange={handleInputChange} required />
          <div className="form-row">
            {lista('expiry_month', 'Mes de expiración', [['', 'Mes'], ...Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1).padStart(2, '0')])])}
            {lista('expiry_year', 'Año de expiración', [['', 'Año'], ...Array.from({ length: 10 }, (_, i) => [new Date().getFullYear() + i, new Date().getFullYear() + i])])}
          </div>
          <label className="casilla"><input type="checkbox" name="is_default" checked={formData.is_default} onChange={handleInputChange} /> Usar como tarjeta principal</label>
          <div className="perfil-acciones">
            <button type="submit" className="btn btn-primary">Guardar</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn btn-outline">Cancelar</button>
          </div>
        </form>
      )}

      {loading ? <p className="perfil-vacio">Cargando tarjetas...</p> : cards.length === 0 ? <p className="perfil-vacio">Guarda una tarjeta para pagar más rápido. Solo se guardan sus últimos 4 dígitos.</p> : (
        <ul className="perfil-lista">
          {cards.map((card) => (
            <li key={card.id}>
              <Icono nombre="tarjeta" />
              <div>
                <strong>{card.card_type.toUpperCase()} •••• {card.last_four_digits}</strong>{card.is_default && <span className="badge">Principal</span>}
                <small>{card.cardholder_name}, vence en {vence(card)}</small>
              </div>
              <div className="perfil-botones">
                {!card.is_default && <button type="button" onClick={() => handleSetDefault(card.id)} className="btn btn-ghost btn-sm">Hacer principal</button>}
                <button type="button" onClick={() => handleDelete(card.id)} className="btn-icon" aria-label={`Eliminar la tarjeta terminada en ${card.last_four_digits}`}><Icono nombre="borrar" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default GestorTarjetas;
