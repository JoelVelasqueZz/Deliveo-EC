import { useState, useEffect } from 'react';
import { useAuth } from '../../compartido/contexto/ContextoAutenticacion';
import twoFactorService from '../api/dos-pasos';
import totpService from '../api/totp';
import ModalConfirmarIdentidad from './ModalConfirmarIdentidad';
import Icono from '../../compartido/componentes/Icono';
import Ventana from '../../compartido/componentes/Ventana';
import { avisar } from '../../compartido/utilidades/avisos';

function AjustesDosPasos() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [method, setMethod] = useState('email'); // 'email' o 'totp'
  const [saving, setSaving] = useState(false);

  // Con los dos pasos activos, el cambio espera a que se confirme la identidad
  const [canUseCode, setCanUseCode] = useState(false);
  const [hasPassword, setHasPassword] = useState(true);
  const [pendingChange, setPendingChange] = useState(null); // { enabled, method }
  const [permiso, setPermiso] = useState();

  // Estados para TOTP
  const [showTotpSetup, setShowTotpSetup] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [settingUpTotp, setSettingUpTotp] = useState(false);

  // Cargar estado al montar
  useEffect(() => {
    loadTwoFactorStatus();
  }, []);

  const loadTwoFactorStatus = async () => {
    try {

      const data = await twoFactorService.getStatus();

      setEnabled(data.enabled || false);
      setMethod(data.method || 'email');
      setCanUseCode(Boolean(data.codigoDisponible));
      setHasPassword(data.tieneContrasena !== false);

    } catch (error) {
      console.error('[2FA Settings] Error cargando estado:', error?.message);
      console.error('[2FA Settings] Error completo:', error.response?.data);
      setEnabled(false);
      setMethod('email');
    }
  };

  const handleStartTotpSetup = async () => {
    try {
      setSettingUpTotp(true);

      const data = await totpService.setupTotp();

      setQrCode(data.qrCode);
      setTotpSecret(data.secret);
      setShowTotpSetup(true);

    } catch (error) {
      console.error('[TOTP] Error:', error?.message);
      avisar('No se pudo preparar la app de autenticación');
    } finally {
      setSettingUpTotp(false);
    }
  };

  const handleVerifyTotp = async () => {
    if (totpVerifyCode.length !== 6) {
      avisar('Escribe el código de 6 dígitos');
      return;
    }

    try {
      setSaving(true);

      await totpService.enableTotp(totpVerifyCode, totpSecret, permiso);

      setEnabled(true);
      setMethod('totp');
      setShowTotpSetup(false);
      setQrCode('');
      setTotpSecret('');
      setTotpVerifyCode('');

      avisar('Tu app de autenticación quedó vinculada', 'bien');
    } catch (error) {
      console.error('[TOTP] Error:', error?.message);
      avisar(error.response?.data?.error || 'Código inválido. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (newEnabled, newMethod = 'email') => {
    if (enabled) setPendingChange({ enabled: newEnabled, method: newMethod });
    else applyChange(newEnabled, newMethod);
  };

  const applyChange = async (newEnabled, newMethod, newPermiso) => {
    try {
      setSaving(true);

      if (newMethod === 'totp' && newEnabled) {
        // Iniciar setup de TOTP. El permiso se usa al activar la app.
        setPermiso(newPermiso);
        await handleStartTotpSetup();
        setSaving(false);
        return;
      }

      if (!newEnabled || newMethod === 'email') {
        // Desactivar o activar Email
        await twoFactorService.toggle(newEnabled, newPermiso);
        setEnabled(newEnabled);
        setMethod(newMethod);

        avisar(newEnabled ? 'Te pediremos un código por correo al entrar' : 'Verificación en dos pasos desactivada', 'bien');
        }
    } catch (error) {
      console.error('Error al cambiar 2FA:', error?.message);
      avisar('No se pudo cambiar la verificación en dos pasos');
    } finally {
      setSaving(false);
    }
  };

  const opcion = (activa, icono, nombre, detalle, alElegir) => (
    <label className={`opcion ${activa ? 'active' : ''}`}>
      <input type="radio" name="two-factor" checked={activa} onChange={alElegir} disabled={saving || settingUpTotp} />
      <Icono nombre={icono} />
      <span><strong>{nombre}</strong><small>{detalle}</small></span>
    </label>
  );

  return (
    <section className="caja">
      <div className="perfil-titulo">
        <h2>Verificación en dos pasos</h2>
        <span className={`badge ${enabled ? 'badge-success' : ''}`}>{enabled ? `Activada (${method === 'totp' ? 'app' : 'correo'})` : 'Desactivada'}</span>
      </div>
      <p className="form-hint">Además de tu contraseña, te pedimos un código al entrar.</p>
      <div className="dos-pasos" role="radiogroup" aria-label="Método de verificación">
        {opcion(!enabled, 'puerta', 'Desactivada', 'Solo tu contraseña', () => handleToggle(false))}
        {opcion(enabled && method === 'email', 'correo', 'Código por correo', `Lo enviamos a ${user?.email} y dura 10 minutos`, () => handleToggle(true, 'email'))}
        {opcion(enabled && method === 'totp', 'celular', 'App de autenticación', 'Google o Microsoft Authenticator. Funciona sin internet y es la más segura', () => handleToggle(true, 'totp'))}
      </div>

      {pendingChange && (
        <ModalConfirmarIdentidad
          canUseCode={canUseCode}
          hasPassword={hasPassword}
          onCancel={() => setPendingChange(null)}
          onConfirmed={async (newPermiso) => {
            const change = pendingChange;
            setPendingChange(null);
            await applyChange(change.enabled, change.method, newPermiso);
          }}
        />
      )}

      {showTotpSetup && (
        <Ventana titulo="Vincula tu app de autenticación" onCerrar={() => !saving && setShowTotpSetup(false)}
          pie={(
            <>
              <button type="button" onClick={() => setShowTotpSetup(false)} disabled={saving} className="btn btn-outline">Cancelar</button>
              <button type="button" onClick={handleVerifyTotp} disabled={saving || totpVerifyCode.length !== 6} className="btn btn-primary">{saving ? 'Verificando...' : 'Verificar y activar'}</button>
            </>
          )}>
          <div className="dos-pasos-guia">
            <div>
              <p>Abre la app en tu celular y escanea este código:</p>
              <img src={qrCode} alt="Código QR para la app de autenticación" />
              <details><summary>No puedo escanearlo</summary><p>Escribe esta clave en la app: <code>{totpSecret}</code></p></details>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="totp-codigo">Código de 6 dígitos que muestra la app</label>
              <input id="totp-codigo" type="text" inputMode="numeric" value={totpVerifyCode} onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="form-input codigo" placeholder="000000" maxLength="6" />
            </div>
          </div>
        </Ventana>
      )}
    </section>
  );
}

export default AjustesDosPasos;
