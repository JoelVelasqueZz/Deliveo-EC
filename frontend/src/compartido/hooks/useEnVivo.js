import { useEffect, useRef } from 'react';
import { escuchar } from '../api/en-vivo';

const RESPALDO = 60000;

/**
 * Llama a "cargar" al empezar y cada vez que algo cambia, sin recargar la página. Si la conexión en vivo falla,
 * también lo hace cada minuto. Con "interesa" se ignoran los avisos que no son de esta pantalla.
 */
export const useEnVivo = (cargar, interesa) => {
  const actual = useRef({ cargar, interesa });
  actual.current = { cargar, interesa };

  useEffect(() => {
    let espera = null;
    const pronto = () => { // varios avisos seguidos son una sola petición
      clearTimeout(espera);
      espera = setTimeout(() => actual.current.cargar(), 150);
    };
    const dejar = escuchar((evento) => { if (!evento || !actual.current.interesa || actual.current.interesa(evento)) pronto(); });
    const cada = setInterval(pronto, RESPALDO);
    return () => { dejar(); clearInterval(cada); clearTimeout(espera); };
  }, []);

  // La primera carga, y otra si cambia lo que se pide (un filtro, una página)
  useEffect(() => { cargar(); }, [cargar]);
};
