import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { inicioDe } from '../../compartido/utilidades/inicio';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import { authService } from '../../compartido/api/autenticacion';

const EntradaGoogle = () => {
  const navigate = useNavigate();
  const { completeLogin } = useAuth();
  const canjeado = useRef(false);

  useEffect(() => {
    // El código sirve una sola vez y StrictMode ejecuta los efectos dos veces
    if (canjeado.current) return;
    canjeado.current = true;

    const code = new URLSearchParams(window.location.hash.slice(1)).get('code');
    // Quitarlo de la barra de direcciones y del historial
    window.history.replaceState(window.history.state, '', window.location.pathname);

    const entrar = async () => {
      try {
        const data = await authService.loginWithGoogle(code);
        if (data.requiresTwoFactor) {
          navigate('/login', { replace: true, state: { twoFactor: data } });
          return;
        }
        completeLogin(data);
        navigate(inicioDe(data.user), { replace: true });
      } catch (error) {
        console.error('❌ [GoogleAuth] Error:', error.response?.data?.error || error.message);
        navigate('/login?error=google_auth_failed', { replace: true });
      }
    };
    entrar();
  }, [navigate, completeLogin]);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#f9fafb'
    }}>
      <div style={{ textAlign: 'center' }}>
        {/* Loading Spinner */}
        <div style={{
          width: '64px',
          height: '64px',
          border: '4px solid #f3f4f6',
          borderTop: '4px solid #f97316',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite',
          margin: '0 auto'
        }} />
        
        {/* Loading Text */}
        <p style={{
          marginTop: '16px',
          color: '#6b7280',
          fontWeight: 500,
          fontSize: '16px'
        }}>
          Completando autenticación con Google...
        </p>
      </div>

      {/* CSS Animation */}
      <style>
        {`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}
      </style>
    </div>
  );
};

export default EntradaGoogle;