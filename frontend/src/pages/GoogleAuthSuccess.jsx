import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';

const GoogleAuthSuccess = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { updateUser } = useAuth();

  useEffect(() => {
    const token = searchParams.get('token');
    const refreshToken = searchParams.get('refreshToken');

    console.log('🔍 [GoogleAuth] Procesando callback de Google...');
    console.log('🔑 [GoogleAuth] Token recibido:', token ? 'Sí' : 'No');
    console.log('🔄 [GoogleAuth] RefreshToken recibido:', refreshToken ? 'Sí' : 'No');

    if (token && refreshToken) {
      const authenticateWithGoogle = async () => {
        try {
          // 1. Guardar tokens en localStorage
          localStorage.setItem('token', token);
          localStorage.setItem('refreshToken', refreshToken);

          console.log('✅ [GoogleAuth] Tokens guardados en localStorage');

          // 2. Llamar a /api/auth/profile para obtener datos completos del usuario
          console.log('📡 [GoogleAuth] Obteniendo datos del usuario...');
          const userData = await authService.getProfile();

          console.log('✅ [GoogleAuth] Datos del usuario recibidos:', userData);

          // 3. Guardar usuario completo en localStorage
          localStorage.setItem('user', JSON.stringify(userData));

          // 4. Actualizar contexto de autenticación con el usuario COMPLETO
          updateUser(userData);

          console.log('✅ [GoogleAuth] Contexto de autenticación actualizado');
          console.log('🏠 [GoogleAuth] Redirigiendo a /menu...');

          // 5. Redirigir al menú
          setTimeout(() => {
            navigate('/menu', { replace: true });
          }, 500);
        } catch (error) {
          console.error('❌ [GoogleAuth] Error procesando autenticación:', error);
          localStorage.removeItem('token');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('user');
          navigate('/login?error=google_auth_failed', { replace: true });
        }
      };

      // Ejecutar la función async
      authenticateWithGoogle();
    } else {
      console.error('❌ [GoogleAuth] No se recibieron tokens válidos');
      navigate('/login?error=google_auth_failed', { replace: true });
    }
  }, [searchParams, navigate, updateUser]);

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

export default GoogleAuthSuccess;