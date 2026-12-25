// Avisos y preguntas de toda la app, en lugar de las ventanas del navegador. Los dibuja componentes/Avisos.jsx.
let estado = { avisos: [], pregunta: null, ventanas: [] };
let numero = 0;
const oyentes = new Set();
const poner = (cambio) => { estado = { ...estado, ...cambio }; oyentes.forEach((f) => f()); };

export const leerAvisos = () => estado;
export const escucharAvisos = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const cerrarAviso = (id) => poner({ avisos: estado.avisos.filter((a) => a.id !== id) });

/** Las ventanas abiertas, de abajo arriba. Los avisos van dentro de la última: fuera de ella quedarían tapados. */
export const apilarVentana = (ventana) => {
  poner({ ventanas: [...estado.ventanas, ventana] });
  return () => poner({ ventanas: estado.ventanas.filter((v) => v !== ventana) });
};
export const esLaDeArriba = (ventana) => estado.ventanas.at(-1) === ventana;

/** Un mensaje corto que se va solo. tipo: 'error' | 'bien' | 'info'. accion: { texto, alPulsar }, un botón */
export const avisar = (texto, tipo = 'error', accion = null) => {
  const id = ++numero;
  poner({ avisos: [...estado.avisos.slice(-2), { id, texto, tipo, accion }] });
  setTimeout(() => cerrarAviso(id), tipo === 'error' || accion ? 7000 : 4000);
};

/** Una pregunta de sí o no. Devuelve una promesa con la respuesta. */
export const preguntar = (titulo, { texto, confirmar = 'Sí, continuar', cancelar = 'No', peligro = false } = {}) => new Promise((responder) => {
  estado.pregunta?.responder(false);
  poner({ pregunta: { titulo, texto, confirmar, cancelar, peligro, responder: (si) => { poner({ pregunta: null }); responder(si); } } });
});
