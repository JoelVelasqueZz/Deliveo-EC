// Qué se hace con una notificación que acaba de llegar: un mensaje en la página si se está mirando y,
// si la persona lo activó, un aviso del navegador cuando la app está en otra pestaña o minimizada.
import { avisar } from './avisos';

const ACTIVADOS = 'avisos-navegador';
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('deliveo-avisos') : null;
const mirando = () => document.visibilityState === 'visible';

canal?.addEventListener('message', ({ data }) => { if (data === '¿alguien mira?' && mirando()) canal.postMessage('yo'); });

/** Si otra pestaña de la app está a la vista: ya lo muestra ella. */
const otraMira = () => new Promise((responder) => {
  if (!canal) return responder(false);
  const oir = ({ data }) => { if (data === 'yo') terminar(true); };
  const terminar = (hay) => { canal.removeEventListener('message', oir); clearTimeout(plazo); responder(hay); };
  const plazo = setTimeout(() => terminar(false), 300);
  canal.addEventListener('message', oir);
  canal.postMessage('¿alguien mira?');
});

// ---------- Avisos del navegador ----------
/** 'activos' | 'apagados' | 'bloqueados' | 'inseguro' (sin HTTPS, como en el wifi de casa) | 'no-hay' */
export const estadoAvisos = () => {
  if (!window.isSecureContext) return 'inseguro';
  if (!('Notification' in window)) return 'no-hay';
  if (Notification.permission === 'denied') return 'bloqueados';
  return Notification.permission === 'granted' && localStorage.getItem(ACTIVADOS) === 'si' ? 'activos' : 'apagados';
};
export const activarAvisos = async () => {
  if (await Notification.requestPermission() === 'granted') localStorage.setItem(ACTIVADOS, 'si');
  return estadoAvisos();
};
export const apagarAvisos = () => { localStorage.removeItem(ACTIVADOS); return estadoAvisos(); };

/** Con la misma etiqueta, varias pestañas ocultas muestran uno solo. */
const avisoDelNavegador = (n, alPulsar) => {
  try {
    const aviso = new Notification(n.title, { body: n.message, tag: n.id, icon: '/logo.svg', lang: 'es' });
    aviso.onclick = () => { window.focus(); aviso.close(); alPulsar(); };
  } catch (error) {
    console.warn('Este navegador no muestra avisos:', error?.message); // Chrome en Android solo los permite de otra forma
  }
};

// Lo que la persona acaba de hacer, o ya tiene delante, no hace falta repetírselo
const yaLoVe = (n) => n.type === 'order_created' || (n.action_url && new URL(n.action_url, window.location.origin).pathname === window.location.pathname);

/** @param nuevas de la más nueva a la más antigua. @param abrir lleva a lo que cuenta una */
export const mostrarNuevas = async (nuevas, abrir) => {
  const [n] = nuevas;
  if (mirando()) {
    const porDecir = nuevas.filter((x) => !yaLoVe(x));
    if (porDecir.length > 0) {
      avisar(porDecir.length > 1 ? `Tienes ${porDecir.length} notificaciones nuevas. ${porDecir[0].message}` : porDecir[0].message, 'info', { texto: 'Ver', alPulsar: () => abrir(porDecir[0]) });
    }
  } else if (n.type !== 'order_created' && estadoAvisos() === 'activos' && !await otraMira()) {
    avisoDelNavegador(n, () => abrir(n));
  }
};
