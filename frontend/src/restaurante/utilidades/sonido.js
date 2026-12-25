// El timbre de un pedido nuevo. Se genera aquí mismo, sin ningún archivo de audio.
// Los navegadores no dejan sonar una página hasta que la persona la toca: por eso existe "activar".
let contexto = null;

export const activarSonido = async () => {
  contexto ??= new AudioContext();
  await contexto.resume();
  return contexto.state === 'running';
};

export const puedeSonar = () => contexto?.state === 'running';

export const timbre = () => {
  if (!puedeSonar()) return;
  [880, 1175, 880, 1175].forEach((frecuencia, i) => {
    const inicio = contexto.currentTime + i * 0.18;
    const nota = contexto.createOscillator();
    const volumen = contexto.createGain();
    nota.frequency.value = frecuencia;
    volumen.gain.setValueAtTime(0.0001, inicio);
    volumen.gain.exponentialRampToValueAtTime(0.35, inicio + 0.02);
    volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.17);
    nota.connect(volumen).connect(contexto.destination);
    nota.start(inicio);
    nota.stop(inicio + 0.18);
  });
};
