import { useState } from 'react';
import twoFactorService from '../api/dos-pasos';
import Mensaje from '../../compartido/componentes/Mensaje';
import Ventana from '../../compartido/componentes/Ventana';

// Pide la contraseña antes de quitar o cambiar los dos pasos, o un código si la cuenta es de Google
// y no tiene contraseña (o no se sabe). onConfirmed recibe el permiso de un solo uso que da el servidor.
function ModalConfirmarIdentidad({ canUseCode, hasPassword, onConfirmed, onCancel }) {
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
    <Ventana titulo="Confirma que eres tú" ancho="corta" como="form" onSubmit={handleSubmit} onCerrar={() => !busy && onCancel()}
      pie={(
        <>
          {canUseCode && (
            <button type="button" className={`btn ${hasPassword || challenge ? 'btn-outline' : 'btn-primary'}`} onClick={requestCode} disabled={busy}>
              {challenge ? 'Pedir otro código' : hasPassword ? 'Entro con Google: usar un código' : 'Pedir código'}
            </button>
          )}
          {(hasPassword || challenge) && (
            <button type="submit" className="btn btn-primary" disabled={busy || (challenge ? code.length !== 6 : !password)}>{busy ? 'Comprobando...' : 'Confirmar'}</button>
          )}
        </>
      )}>
      {challenge ? (
        <div className="form-group">
          <label className="form-label" htmlFor="identidad">{challenge.method === 'totp' ? 'Código de 6 dígitos de tu app de autenticación' : 'Código de 6 dígitos que enviamos a tu correo'}</label>
          <input id="identidad" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="form-input codigo" placeholder="000000" autoFocus />
        </div>
      ) : !hasPassword ? (
        <p>Entras con Google y no tienes contraseña. Pide un código para cambiar la verificación en dos pasos.</p>
      ) : (
        <div className="form-group">
          <label className="form-label" htmlFor="identidad">Escribe tu contraseña para hacer el cambio</label>
          <input id="identidad" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="form-input" autoFocus />
        </div>
      )}
      {error && <Mensaje tipo="error">{error}</Mensaje>}
    </Ventana>
  );
}

export default ModalConfirmarIdentidad;
