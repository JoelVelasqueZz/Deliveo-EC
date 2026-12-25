import { useState } from 'react';
import { Link } from 'react-router-dom';
import passwordResetService from '../api/recuperar-contrasena';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Acceso, Campo } from '../componentes/Acceso';

function OlvideContrasena() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // El servidor genera el enlace y lo envía por correo
      await passwordResetService.requestReset(email);
      setSuccess(true);
    } catch (err) {
      console.error('❌ [Forgot Password] Error:', err.message);
      setError(err.response?.data?.error || 'Error al enviar email de recuperación');
    } finally {
      setLoading(false);
    }
  };

  const volver = <Link to="/login">Volver a iniciar sesión</Link>;
  if (success) {
    return (
      <Acceso titulo="Revisa tu correo" pie={volver}>
        <Mensaje tipo="success" icono="correo"><p>Si <strong>{email}</strong> está registrado, recibirás un enlace para cambiar tu contraseña.</p></Mensaje>
      </Acceso>
    );
  }
  return (
    <Acceso titulo="Recuperar contraseña" texto="Escribe tu correo y te enviaremos un enlace para cambiarla." error={error} pie={volver}>
      <form onSubmit={handleSubmit}>
        <Campo etiqueta="Correo electrónico" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="tu@correo.com" autoComplete="email" />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg btn-block">{loading ? 'Enviando...' : 'Enviar enlace'}</button>
      </form>
    </Acceso>
  );
}

export default OlvideContrasena;
