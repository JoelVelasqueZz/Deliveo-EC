import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import { authService } from '../../compartido/api/autenticacion';
import GestorDirecciones from '../componentes/GestorDirecciones';
import GestorTarjetas from '../componentes/GestorTarjetas';
import AjustesDosPasos from '../componentes/AjustesDosPasos';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Inicial } from '../../compartido/componentes/MenuCuenta';
import { preguntar } from '../../compartido/utilidades/avisos';
import { NOMBRE_ROL } from '../../compartido/utilidades/inicio';
import { Campo } from '../componentes/Acceso';
import './Perfil.css';

function Perfil() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    phone: user?.phone || ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const response = await authService.updateProfile(formData);
      updateUser(response.user);
      setSuccess('Tus datos se guardaron');
      setIsEditing(false);
    } catch (err) {
      console.error('Error al actualizar perfil:', err);
      setError(err.response?.data?.error || 'Error al actualizar perfil');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      name: user?.name || '',
      phone: user?.phone || ''
    });
    setIsEditing(false);
    setError('');
    setSuccess('');
  };

  const handleLogout = async () => {
    if (await preguntar('¿Cerrar sesión?', { confirmar: 'Cerrar sesión', cancelar: 'Quedarme' })) {
      await logout();
      navigate('/');
    }
  };

  const desde = user?.created_at && new Date(user.created_at).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div className="pagina contenedor perfil">
      <header className="perfil-cabeza">
        <Inicial nombre={user?.name} />
        <div>
          <h1>{user?.name}</h1>
          <p>{NOMBRE_ROL[user?.role]}{desde && `, desde el ${desde}`}</p>
        </div>
        <button type="button" onClick={handleLogout} className="btn btn-outline"><Icono nombre="salir" /> Cerrar sesión</button>
      </header>

      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {success && <Mensaje tipo="success">{success}</Mensaje>}

      <section className="caja">
        <div className="perfil-titulo">
          <h2>Tus datos</h2>
          {!isEditing && <button type="button" onClick={() => setIsEditing(true)} className="btn btn-outline btn-sm"><Icono nombre="editar" /> Editar</button>}
        </div>
        {!isEditing ? (
          <dl className="perfil-datos">
            <div><dt>Nombre</dt><dd>{user?.name}</dd></div>
            <div><dt>Correo</dt><dd>{user?.email}</dd></div>
            <div><dt>Teléfono</dt><dd>{user?.phone || 'Sin teléfono'}</dd></div>
          </dl>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <Campo etiqueta="Nombre completo" name="name" value={formData.name} onChange={handleChange} required autoComplete="name" />
              <Campo etiqueta="Teléfono" type="tel" name="phone" value={formData.phone} onChange={handleChange} placeholder="0999999999" autoComplete="tel" />
            </div>
            <p className="form-hint">El correo ({user?.email}) no se puede cambiar.</p>
            <div className="perfil-acciones">
              <button type="submit" disabled={loading} className="btn btn-primary">{loading ? 'Guardando...' : 'Guardar cambios'}</button>
              <button type="button" onClick={handleCancel} className="btn btn-outline">Cancelar</button>
            </div>
          </form>
        )}
      </section>

      <GestorDirecciones />
      <GestorTarjetas />
      <AjustesDosPasos />
    </div>
  );
}

export default Perfil;
