// Una sola conexión en vivo para toda la app. El servidor avisa por ella de qué pedido cambió; los datos se piden
// después, con los permisos de siempre. Se abre con fetch y no con EventSource porque el token debe ir en la
// cabecera, nunca en la URL.
import api, { API_BASE_URL } from './api';

const oyentes = new Set();
let control = null; // AbortController de la conexión abierta
let ultimo = null; // último evento recibido, para recuperar los que falten al reconectar

const avisar = (evento) => oyentes.forEach((oyente) => oyente(evento));
const pausa = (ms, signal) => new Promise((listo) => {
  const temporizador = setTimeout(listo, ms);
  signal.addEventListener('abort', () => { clearTimeout(temporizador); listo(); }, { once: true });
});

const leer = async (respuesta) => {
  const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
  let pendiente = '';
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return;
    pendiente += value;
    const mensajes = pendiente.split('\n\n');
    pendiente = mensajes.pop();
    for (const mensaje of mensajes) {
      ultimo = mensaje.match(/^id: (\d+)$/m)?.[1] ?? ultimo;
      const datos = mensaje.match(/^data: (.*)$/m)?.[1];
      if (datos) avisar(JSON.parse(datos));
    }
  }
};

const mantener = async (signal) => {
  let espera = 1000;
  while (!signal.aborted) {
    try {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      if (!token) return;
      const respuesta = await fetch(`${API_BASE_URL}/live`, {
        headers: { Authorization: `Bearer ${token}`, ...(ultimo && { 'Last-Event-ID': ultimo }) }, cache: 'no-store', signal
      });
      if (respuesta.ok) {
        const inicio = Date.now();
        avisar(null); // pudo pasar algo mientras no había conexión: cada pantalla vuelve a pedir lo suyo
        await leer(respuesta);
        // Si se cortó enseguida, se espera cada vez más: puede haber demasiadas pestañas abiertas
        if (Date.now() - inicio > 30000) espera = 1000;
      } else if (respuesta.status === 401) {
        await api.get('/notifications', { params: { limit: 1 } }); // renueva la sesión, o la cierra si ya no vale
      }
    } catch (error) {
      if (!signal.aborted) console.warn('Conexión en vivo interrumpida:', error?.message);
    }
    await pausa(espera, signal);
    espera = Math.min(espera * 2, 30000);
  }
};

/** Llama a "oyente" con { type, order_id }, o con null cuando conviene pedirlo todo de nuevo. Devuelve cómo dejar de oír. */
export const escuchar = (oyente) => {
  oyentes.add(oyente);
  if (!control) {
    control = new AbortController();
    mantener(control.signal);
  }
  return () => {
    oyentes.delete(oyente);
    if (oyentes.size === 0) {
      control?.abort();
      control = null;
      ultimo = null; // la próxima puede ser de otra cuenta
    }
  };
};
