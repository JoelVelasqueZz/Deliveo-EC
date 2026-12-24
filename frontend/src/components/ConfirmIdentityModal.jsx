import { useState } from 'react';
import twoFactorService from '../services/twoFactorService';
import './TwoFactorSettings.css';

// Pide la contraseña antes de quitar o cambiar los dos pasos, o un código si la cuenta es de Google
// y no tiene contraseña (o no se sabe). onConfirmed recibe el permiso de un solo uso que da el servidor.
function ConfirmIdentityModal({ canUseCode, hasPassword, onConfirmed, onCancel }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState(null); // { challengeId, method }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo confirmar tu identidad');
    } finally {
      setBusy(false);
    }
  };

  const requestCode = () => run(async () => {
    setChallenge(await twoFactorService.requestConfirmationCode());
    setCode('');
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const data = await twoFactorService.confirmIdentity(
        challenge ? { challengeId: challenge.challengeId, code } : { password }
      );
      await onConfirmed(data.permiso);
    });
  };

  return (
    <div className="totp-setup-modal" role="dialog" aria-modal="true" aria-label="Confirma tu identidad">
      <div className="modal-overlay" onClick={() => !busy && onCancel()}></div>
      <form className="modal-content" onSubmit={handleSubmit}>
        <h3>🔐 Confirma tu identidad</h3>

        {challenge ? (
          <>
            <p>
              {challenge.method === 'totp'
                ? 'Ingresa el código de 6 dígitos que aparece en tu app de autenticación:'
                : 'Ingresa el código de 6 dígitos que enviamos a tu correo:'}
            </p>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="Código de confirmación"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="totp-code-input"
              placeholder="000000"
              autoFocus
            />
          </>
        ) : !hasPassword ? (
          <p>Entras con Google y no tienes contraseña. Pide un código para cambiar la verificación en dos pasos.</p>
        ) : (
          <>
            <p>Escribe tu contraseña para cambiar la verificación en dos pasos:</p>
            <input
              type="password"
              autoComplete="current-password"
              aria-label="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              placeholder="••••••••"
              autoFocus
            />
          </>
        )}

        {error && <div className="alert alert-error" role="alert"><p>⚠️ {error}</p></div>}

        <div className="modal-actions">
          {(hasPassword || challenge) && (
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || (challenge ? code.length !== 6 : !password)}
            >
              {busy ? 'Comprobando...' : 'Confirmar'}
            </button>
          )}
          {canUseCode && (
            <button type="button" className={`btn ${hasPassword || challenge ? 'btn-secondary' : 'btn-primary'}`} onClick={requestCode} disabled={busy}>
              {challenge ? 'Pedir otro código' : hasPassword ? 'Entro con Google: usar un código' : 'Pedir código'}
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}

export default ConfirmIdentityModal;
