import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import passwordResetService from '../api/recuperar-contrasena';
import Mensaje from '../../compartido/componentes/Mensaje';
import { Cargando } from '../../compartido/componentes/Vacio';
import { Acceso, Campo } from '../componentes/Acceso';

function RestablecerContrasena() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [sinRespuesta, setSinRespuesta] = useState(false);

  // Verificar token al montar
  useEffect(() => {
    const verifyToken = async () => {
      if (!token) {
        setError('Al enlace le falta una parte. Ábrelo otra vez desde el correo');
        setVerifying(false);
        return;
      }

      try {
        const data = await passwordResetService.verifyToken(token);
        setEmail(data.email);
      } catch (err) {
        setSinRespuesta(!err.response || err.response.status >= 500);
        setError(err.response?.data?.error || 'No pudimos comprobarlo. Revisa tu conexión e inténtalo de nuevo');
      } finally {
        setVerifying(false);
      }
    };

    verifyToken();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    setLoading(true);

    try {
      await passwordResetService.resetPassword(token, password);
      setSuccess(true);

      // Redirigir al login después de 3 segundos
      setTimeout(() => {
        navigate('/login');
      }, 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Error al restablecer contraseña');
    } finally {
      setLoading(false);
    }
  };

  if (verifying) return <Cargando texto="Comprobando el enlace..." />;

  if (sinRespuesta) {
    return (
      <Acceso titulo="No pudimos abrir el enlace" texto={error}>
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary btn-lg btn-block acceso-otro">Intentar de nuevo</button>
      </Acceso>
    );
  }
  if (error && !email) {
    return (
      <Acceso titulo={token ? 'Este enlace ya no sirve' : 'El enlace está incompleto'} texto={token ? 'Caducó o ya se usó. Pide otro y te llegará al correo.' : `${error}, o pide otro.`}>
        <Link to="/forgot-password" className="btn btn-primary btn-lg btn-block acceso-otro">Pedir otro enlace</Link>
      </Acceso>
    );
  }
  if (success) {
    return (
      <Acceso titulo="Contraseña cambiada" pie={<Link to="/login">Iniciar sesión</Link>}>
        <Mensaje tipo="success">Ya puedes entrar con tu contraseña nueva. Te llevamos en un momento.</Mensaje>
      </Acceso>
    );
  }
  return (
    <Acceso titulo="Contraseña nueva" texto={<>Para <strong>{email}</strong></>} error={error}>
      <form onSubmit={handleSubmit}>
        <Campo etiqueta="Contraseña nueva" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Mínimo 6 caracteres" autoComplete="new-password" />
        <Campo etiqueta="Confirmar contraseña" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required autoComplete="new-password" />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg btn-block">{loading ? 'Guardando...' : 'Cambiar contraseña'}</button>
      </form>
    </Acceso>
  );
}

export default RestablecerContrasena;
