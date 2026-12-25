import { useState, useEffect } from 'react';
import addressService from '../api/direcciones';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { avisar, preguntar } from '../../compartido/utilidades/avisos';
import { Campo } from './Acceso';

function GestorDirecciones() {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    street: '',
    city: '',
    postal_code: '',
    reference: '',
    is_default: false
  });

  useEffect(() => {
    loadAddresses();
  }, []);

  const loadAddresses = async () => {
    try {
      setLoading(true);
      const response = await addressService.getAddresses();
      setAddresses(response.addresses || []);
      setError('');
    } catch (err) {
      console.error('Error al cargar direcciones:', err);
      setError('Error al cargar direcciones');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === 'checkbox' ? checked : value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      if (editingId) {
        await addressService.updateAddress(editingId, formData);
        avisar('Dirección actualizada', 'bien');
      } else {
        await addressService.createAddress(formData);
        avisar('Dirección guardada', 'bien');
      }

      resetForm();
      await loadAddresses();
    } catch (err) {
      console.error('Error al guardar dirección:', err);
      setError(err.response?.data?.error || 'Error al guardar dirección');
    }
  };

  const handleEdit = (address) => {
    setFormData({
      street: address.street,
      city: address.city,
      postal_code: address.postal_code || '',
      reference: address.reference || '',
      is_default: address.is_default
    });
    setEditingId(address.id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!await preguntar('¿Eliminar esta dirección?', { confirmar: 'Eliminar', peligro: true })) {
      return;
    }

    try {
      await addressService.deleteAddress(id);
      avisar('Dirección eliminada', 'bien');
      await loadAddresses();
    } catch (err) {
      console.error('Error al eliminar dirección:', err);
      setError(err.response?.data?.error || 'Error al eliminar dirección');
    }
  };

  const handleSetDefault = async (id) => {
    try {
      await addressService.setDefault(id);
      avisar('Dirección principal cambiada', 'bien');
      await loadAddresses();
    } catch (err) {
      console.error('Error al establecer dirección predeterminada:', err);
      setError(err.response?.data?.error || 'Error al establecer dirección predeterminada');
    }
  };

  const resetForm = () => {
    setFormData({
      street: '',
      city: '',
      postal_code: '',
      reference: '',
      is_default: false
    });
    setEditingId(null);
    setShowForm(false);
  };

  return (
    <section className="caja">
      <div className="perfil-titulo">
        <h2>Direcciones</h2>
        {!showForm && <button type="button" onClick={() => setShowForm(true)} className="btn btn-outline btn-sm"><Icono nombre="mas" /> Nueva dirección</button>}
      </div>
      {error && <Mensaje tipo="error">{error}</Mensaje>}

      {showForm && (
        <form onSubmit={handleSubmit} className="perfil-form">
          <h3>{editingId ? 'Editar dirección' : 'Nueva dirección'}</h3>
          <Campo etiqueta="Calle y número" name="street" value={formData.street} onChange={handleChange} required placeholder="Av. Principal 123" autoComplete="street-address" />
          <div className="form-row">
            <Campo etiqueta="Ciudad" name="city" value={formData.city} onChange={handleChange} required placeholder="Quito" autoComplete="address-level2" />
            <Campo etiqueta={<>Código postal <small>(opcional)</small></>} name="postal_code" value={formData.postal_code} onChange={handleChange} placeholder="170150" autoComplete="postal-code" />
          </div>
          <Campo etiqueta={<>Referencia <small>(opcional)</small></>} name="reference" value={formData.reference} onChange={handleChange} placeholder="Edificio azul, cerca del parque" />
          <label className="casilla"><input type="checkbox" name="is_default" checked={formData.is_default} onChange={handleChange} /> Usar como dirección principal</label>
          <div className="perfil-acciones">
            <button type="submit" className="btn btn-primary">Guardar</button>
            <button type="button" onClick={resetForm} className="btn btn-outline">Cancelar</button>
          </div>
        </form>
      )}

      {loading ? <p className="perfil-vacio">Cargando direcciones...</p> : addresses.length === 0 ? <p className="perfil-vacio">Guarda una dirección para no escribirla en cada pedido.</p> : (
        <ul className="perfil-lista">
          {addresses.map((address) => (
            <li key={address.id}>
              <Icono nombre="ubicacion" />
              <div>
                <strong>{address.street}</strong>{address.is_default && <span className="badge">Principal</span>}
                <small>{address.city}{address.postal_code && `, ${address.postal_code}`}</small>
                {address.reference && <small>{address.reference}</small>}
              </div>
              <div className="perfil-botones">
                {!address.is_default && <button type="button" onClick={() => handleSetDefault(address.id)} className="btn btn-ghost btn-sm">Hacer principal</button>}
                <button type="button" onClick={() => handleEdit(address)} className="btn-icon" aria-label={`Editar ${address.street}`}><Icono nombre="editar" /></button>
                <button type="button" onClick={() => handleDelete(address.id)} className="btn-icon" aria-label={`Eliminar ${address.street}`}><Icono nombre="borrar" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default GestorDirecciones;
