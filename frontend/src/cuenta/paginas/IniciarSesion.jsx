import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import { inicioDe } from '../../compartido/utilidades/inicio';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import twoFactorService from '../api/dos-pasos';
import totpService from '../api/totp';
import { API_BASE_URL } from '../../compartido/api/api';
import { FcGoogle } from 'react-icons/fc';
import './acceso.css';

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
      console.error('❌ [Login] Error en login:', err.message);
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
      console.error('❌ [Login] Error:', err.message);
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
      console.error('❌ [Login] Error reenviando código:', err.message);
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

  return (
    <div className="auth-page">
      <div className="auth-container animate-fade-in-up">
        {/* Auth Card */}
        <div className="auth-card card card-elevated">
          {!showTwoFactorForm ? (
            <>
              {/* Login Form */}
              {/* Header */}
              <div className="auth-header">
                <div className="auth-icon">🔐</div>
                <h2 className="heading-3">Iniciar Sesión</h2>
                <p className="text-muted">Accede a tu cuenta para continuar</p>
              </div>

              {/* Error Alert */}
              {error && (
                <div className="alert alert-error animate-shake">
                  <span>⚠️</span>
                  <p>{error}</p>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleLoginSubmit} className="auth-form">
                {/* Email Input */}
                <div className="form-group">
                  <label className="label">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="input input-lg"
                    placeholder="tu@email.com"
                    autoComplete="email"
                  />
                </div>

                {/* Password Input */}
                <div className="form-group">
                  <label className="label">Contraseña</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="input input-lg"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary btn-lg btn-block hover-lift"
                >
                  {loading ? (
                    <>
                      <span className="loading-spinner loading-spinner-primary"></span>
                      Iniciando sesión...
                    </>
                  ) : (
                    'Iniciar Sesión'
                  )}
                </button>

                {/* Forgot Password Link */}
                <div style={{ textAlign: 'center', marginTop: '16px' }}>
                  <Link
                    to="/forgot-password"
                    className="text-muted hover-underline"
                    style={{ fontSize: '14px' }}
                  >
                    ¿Olvidaste tu contraseña?
                  </Link>
                </div>
              </form>

              {/* Divisor */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                margin: '24px 0',
                gap: '12px'
              }}>
                <div style={{ flex: 1, height: '1px', backgroundColor: '#e5e7eb' }}></div>
                <span style={{ color: '#6b7280', fontSize: '14px' }}>O continúa con</span>
                <div style={{ flex: 1, height: '1px', backgroundColor: '#e5e7eb' }}></div>
              </div>

              {/* Botón de Google */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="btn btn-outline btn-lg btn-block hover-lift"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <FcGoogle size={24} />
                <span style={{ fontWeight: 500 }}>Continuar con Google</span>
              </button>

              {/* Footer */}
              <div className="auth-footer">
                <p className="text-muted">
                  ¿No tienes cuenta?{' '}
                  <Link to="/register" className="auth-link text-primary font-semibold hover-underline">
                    Regístrate aquí
                  </Link>
                </p>
              </div>
            </>
          ) : (
            <>
              {/* 2FA Verification Form */}
              {/* Header */}
              <div className="auth-header">
                <div className="auth-icon">{twoFactorMethod === 'totp' ? '🔑' : '📧'}</div>
                <h2 className="heading-3">Verificación en dos pasos</h2>
                <p className="text-muted">
                  {twoFactorMethod === 'totp' ? (
                    <>
                      Abre tu app de autenticación e ingresa el código de 6 dígitos
                    </>
                  ) : (
                    <>
                      Hemos enviado un código de 6 dígitos a <strong>{userEmail}</strong>
                    </>
                  )}
                </p>
              </div>

              {/* Error Alert */}
              {error && (
                <div className="alert alert-error animate-shake">
                  <span>⚠️</span>
                  <p>{error}</p>
                </div>
              )}

              {/* Success Alert */}
              {!error && resendCooldown === 60 && (
                <div className="alert alert-success">
                  <span>✅</span>
                  <p>Código enviado exitosamente. Revisa tu bandeja de entrada.</p>
                </div>
              )}

              {/* 2FA Form */}
              <form onSubmit={handleTwoFactorSubmit} className="auth-form">
                {/* Code Input */}
                <div className="form-group">
                  <label className="label">Código de verificación</label>
                  <input
                    type="text"
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                    className="input input-lg two-factor-code-input"
                    placeholder="000000"
                    maxLength="6"
                    autoComplete="off"
                    style={{
                      fontSize: '24px',
                      letterSpacing: '8px',
                      textAlign: 'center',
                      fontFamily: 'monospace'
                    }}
                  />
                  <small className="text-muted">
                    Intentos restantes: <strong>{attemptsLeft}</strong>
                  </small>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading || twoFactorCode.length !== 6}
                  className="btn btn-primary btn-lg btn-block hover-lift"
                >
                  {loading ? (
                    <>
                      <span className="loading-spinner loading-spinner-primary"></span>
                      Verificando...
                    </>
                  ) : (
                    'Verificar código'
                  )}
                </button>

                {/* Resend Button - Solo para Email */}
                {twoFactorMethod === 'email' && (
                  <button
                    type="button"
                    onClick={handleResendCode}
                    disabled={resendCooldown > 0 || loading}
                    className="btn btn-outline btn-lg btn-block"
                    style={{ marginTop: '12px' }}
                  >
                    {resendCooldown > 0 ? (
                      `Reenviar código en ${resendCooldown}s`
                    ) : (
                      'Reenviar código'
                    )}
                  </button>
                )}

                {/* Back Button */}
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="btn btn-ghost btn-lg btn-block"
                  style={{ marginTop: '12px' }}
                >
                  ← Volver al inicio de sesión
                </button>
              </form>
            </>
          )}
        </div>

        {/* Back to Home Link */}
        {!showTwoFactorForm && (
          <div className="auth-back">
            <Link to="/" className="text-muted hover-underline">
              ← Volver al inicio
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default IniciarSesion;