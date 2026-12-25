import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { inicioDe } from '../../compartido/utilidades/inicio';
import { Cargando } from '../../compartido/componentes/Vacio';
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
        console.error('[GoogleAuth] Error:', error.response?.data?.error || error.message);
        navigate('/login?error=google_auth_failed', { replace: true });
      }
    };
    entrar();
  }, [navigate, completeLogin]);

  return <Cargando texto="Entrando con Google..." />;
};

export default EntradaGoogle;
