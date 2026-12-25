import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import { Acceso, Campo } from '../componentes/Acceso';

function Registro() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Validaciones
    if (formData.password !== formData.confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    if (formData.password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    setLoading(true);

    try {
      await register({
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        password: formData.password
      });
      navigate('/menu');
    } catch (err) {
      setError(err.response?.data?.error || 'Error al registrarse');
    } finally {
      setLoading(false);
    }
  };

  const campo = (name, opciones) => ({ name, value: formData[name], onChange: handleChange, ...opciones });

  return (
    <Acceso titulo="Crear una cuenta" error={error} pie={<>¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link></>}>
      <form onSubmit={handleSubmit}>
        <Campo etiqueta="Nombre completo" {...campo('name', { required: true, autoComplete: 'name' })} />
        <Campo etiqueta="Correo electrónico" type="email" {...campo('email', { required: true, placeholder: 'tu@correo.com', autoComplete: 'email' })} />
        <Campo etiqueta={<>Teléfono <small>(opcional)</small></>} type="tel" {...campo('phone', { placeholder: '0999999999', autoComplete: 'tel' })} />
        <Campo etiqueta="Contraseña" type="password" error={formData.password && formData.password.length < 6 ? 'Debe tener al menos 6 caracteres' : ''} {...campo('password', { required: true, placeholder: 'Mínimo 6 caracteres', autoComplete: 'new-password' })} />
        <Campo etiqueta="Confirmar contraseña" type="password" error={formData.confirmPassword && formData.password !== formData.confirmPassword ? 'Las contraseñas no coinciden' : ''} {...campo('confirmPassword', { required: true, placeholder: 'Repite tu contraseña', autoComplete: 'new-password' })} />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg btn-block">{loading ? 'Creando tu cuenta...' : 'Crear cuenta'}</button>
      </form>
    </Acceso>
  );
}

export default Registro;
