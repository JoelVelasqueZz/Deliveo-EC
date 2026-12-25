import { useState, useEffect } from 'react';
import Icono from './Icono';

/** Una foto que exige sesión. "leer" devuelve el archivo; se pide al pulsar el botón. */
function FotoPrivada({ leer, texto }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (url) return <img className="private-photo" src={url} alt={texto} />;
  const ver = () => leer().then((archivo) => setUrl(URL.createObjectURL(archivo))).catch(() => setError('No se pudo abrir la foto'));
  return <>{error && <p className="form-hint">{error}</p>}<button type="button" className="btn btn-outline btn-sm" onClick={ver}><Icono nombre="camara" /> Ver la foto</button></>;
}

export default FotoPrivada;
