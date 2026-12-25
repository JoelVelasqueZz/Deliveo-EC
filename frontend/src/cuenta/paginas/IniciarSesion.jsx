import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import { inicioDe } from '../../compartido/utilidades/inicio';
import { puedeUsarGoogle } from '../../compartido/utilidades/navegador';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import twoFactorService from '../api/dos-pasos';
import totpService from '../api/totp';
import { API_BASE_URL } from '../../compartido/api/api';
import { FcGoogle } from 'react-icons/fc';
import { Acceso, Campo } from '../componentes/Acceso';
import Mensaje from '../../compartido/componentes/Mensaje';

function IniciarSesion() {
  // Login states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, completeLogin } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Si se entró con Google y la cuenta usa dos pasos, EntradaGoogle deja aquí el desafío
  const googleChallenge = useLocation().state?.twoFactor;

  // 2FA states
  const [showTwoFactorForm, setShowTwoFactorForm] = useState(!!googleChallenge);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [challengeId, setChallengeId] = useState(googleChallenge?.challengeId || null);
  const [userEmail, setUserEmail] = useState(googleChallenge?.email || '');
  const [attemptsLeft, setAttemptsLeft] = useState(3);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [twoFactorMethod, setTwoFactorMethod] = useState(googleChallenge?.twoFactorMethod || 'email');

  // Cooldown timer effect
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => {
        setResendCooldown(resendCooldown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  // Check for Google Auth error in URL
  useEffect(() => {
    const googleError = searchParams.get('error');
    if (googleError === 'google_auth_failed') {
      setError('Error al autenticar con Google. Por favor, intenta nuevamente.');
    } else if (googleError === 'google_no_configurado') {
      setError('Entrar con Google no está configurado. Usa tu correo y contraseña.');
    } else if (googleError === 'google_callback_error') {
      setError('Error en el proceso de autenticación con Google. Intenta de nuevo.');
    }
  }, [searchParams]);

  // Handle Google Login
  const handleGoogleLogin = () => {
    // Redirigir al endpoint de Google OAuth
    window.location.href = `${API_BASE_URL}/auth/google`;
  };

  // Handle initial login
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await login(email, password);

      // Check if 2FA is required
      if (response?.requiresTwoFactor) {
        setShowTwoFactorForm(true);
        setChallengeId(response.challengeId);
        setUserEmail(response.email);
        setTwoFactorMethod(response.twoFactorMethod);
        setAttemptsLeft(3);
        // Si es Email, el servidor ya envió el código. Si es TOTP, el usuario usa su app.
        if (response.twoFactorMethod === 'email') {
          setResendCooldown(60);
        }
      } else {
        // Normal login without 2FA
        navigate(inicioDe(response.user));
      }
    } catch (err) {
      console.error('[Login] Error en login:', err.message);
      setError(err.response?.data?.error || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  // Handle 2FA code verification
  const handleTwoFactorSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const session = twoFactorMethod === 'totp'
        ? await totpService.verifyTotp(challengeId, twoFactorCode)
        : await twoFactorService.verifyCode(challengeId, twoFactorCode);

      completeLogin(session);
      navigate(inicioDe(session.user));
    } catch (err) {
      console.error('[Login] Error:', err.message);
      const errorMessage = err.response?.data?.error || 'Código inválido';

      setError(errorMessage);

      const newAttempts = attemptsLeft - 1;
      setAttemptsLeft(newAttempts);

      if (newAttempts === 0) {
        setError(twoFactorMethod === 'totp'
          ? 'Has excedido el número de intentos. Vuelve a iniciar sesión.'
          : 'Has excedido el número de intentos. Por favor, solicita un nuevo código.');
        setTwoFactorCode('');
      }
    } finally {
      setLoading(false);
    }
  };

  // Handle resend code
  const handleResendCode = async () => {
    if (resendCooldown > 0) return;

    setError('');
    setLoading(true);

    try {
      await twoFactorService.resendCode(challengeId);
      setResendCooldown(60);
      setAttemptsLeft(3);
      setTwoFactorCode('');
      setError('');
    } catch (err) {
      console.error('[Login] Error reenviando código:', err.message);
      setError(err.response?.data?.error || 'Error al reenviar el código. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  // Handle back to login
  const handleBackToLogin = () => {
    setShowTwoFactorForm(false);
    setTwoFactorCode('');
    setChallengeId(null);
    setUserEmail('');
    setAttemptsLeft(3);
    setResendCooldown(0);
    setError('');
  };

  if (showTwoFactorForm) {
    const porApp = twoFactorMethod === 'totp';
    return (
      <Acceso titulo="Verificación en dos pasos" error={error}
        texto={porApp ? 'Abre tu app de autenticación y escribe el código de 6 dígitos.' : <>Enviamos un código de 6 dígitos a <strong>{userEmail}</strong></>}>
        {!error && resendCooldown === 60 && <Mensaje tipo="success">Código enviado. Revisa tu bandeja de entrada.</Mensaje>}
        <form onSubmit={handleTwoFactorSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="codigo">Código de verificación</label>
            <input id="codigo" type="text" inputMode="numeric" value={twoFactorCode} onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))} required className="form-input codigo" placeholder="000000" maxLength="6" autoComplete="one-time-code" />
            <p className="form-hint">Intentos restantes: <strong>{attemptsLeft}</strong></p>
          </div>
          <button type="submit" disabled={loading || twoFactorCode.length !== 6} className="btn btn-primary btn-lg btn-block">{loading ? 'Verificando...' : 'Verificar código'}</button>
          {!porApp && <button type="button" onClick={handleResendCode} disabled={resendCooldown > 0 || loading} className="btn btn-outline btn-block">{resendCooldown > 0 ? `Reenviar código en ${resendCooldown} s` : 'Reenviar código'}</button>}
          <button type="button" onClick={handleBackToLogin} className="btn btn-ghost btn-block">Volver al inicio de sesión</button>
        </form>
      </Acceso>
    );
  }

  return (
    <Acceso titulo="Iniciar sesión" error={error} pie={<>¿No tienes cuenta? <Link to="/register">Regístrate</Link></>}>
      <form onSubmit={handleLoginSubmit}>
        <Campo etiqueta="Correo electrónico" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="tu@correo.com" autoComplete="email" />
        <Campo etiqueta="Contraseña" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg btn-block">{loading ? 'Entrando...' : 'Entrar'}</button>
        <Link to="/forgot-password" className="acceso-olvido">¿Olvidaste tu contraseña?</Link>
      </form>
      {puedeUsarGoogle() && <>
        <p className="acceso-o">o</p>
        <button type="button" onClick={handleGoogleLogin} className="btn btn-outline btn-lg btn-block"><FcGoogle size={22} /> Continuar con Google</button>
      </>}
    </Acceso>
  );
}

export default IniciarSesion;
