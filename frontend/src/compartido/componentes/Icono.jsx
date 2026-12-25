// Los iconos de la app, dibujados sobre una cuadrícula de 24. Heredan el color y el tamaño del texto.
// En "relleno" van los que se pintan enteros; el resto son trazos.
const TRAZOS = {
  buscar: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.3 15.3 20 20',
  bolsa: 'M5 8.5h14l-.9 11.5H5.9L5 8.5ZM8.8 11V7.2a3.2 3.2 0 0 1 6.4 0V11',
  campana: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 20.5h4',
  persona: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20.5c.6-3.6 3.6-5.5 7.5-5.5s6.9 1.9 7.5 5.5',
  personas: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM2.5 19.5c.5-3.2 3-5 6.5-5s6 1.8 6.5 5M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.9c2 .7 3.2 2.3 3.5 4.6',
  corazon: 'M12 20S3.5 15 3.5 9.3A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.4C20.5 15 12 20 12 20Z',
  cupon: 'M3.5 6.5h17v3.3a2.2 2.2 0 0 0 0 4.4v3.3h-17v-3.3a2.2 2.2 0 0 0 0-4.4V6.5ZM14 6.5v2M14 11v2M14 15.5v2',
  comanda: 'M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5v-17ZM9 8h6M9 11.5h6M9 15h3.5',
  moto: 'M6 14.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5ZM18 14.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5ZM8.7 17.3h4.3l3.2-6.3M14 6h2.3l2.3 8.5M3.5 11.5h6.3l1.7 3M4.5 8h4.5v3.5',
  tienda: 'M4.5 4.5h15l1.5 5a2.9 2.9 0 0 1-4.5 1.7 3.8 3.8 0 0 1-4.5 0 3.8 3.8 0 0 1-4.5 0A2.9 2.9 0 0 1 3 9.5l1.5-5ZM5 12v8h14v-8M10 20v-4.5h4V20',
  reloj: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7.5V12l3 2.5',
  ubicacion: 'M12 21s7-6.2 7-11.2A7 7 0 0 0 5 9.8C5 14.8 12 21 12 21ZM12 7.3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  candado: 'M5.5 10.5h13v10h-13v-10ZM8.5 10.5V7.3a3.5 3.5 0 0 1 7 0v3.2M12 14.5v2',
  tarjeta: 'M3 5.5h18v13H3v-13ZM3 10h18M6.5 15h4',
  efectivo: 'M2.5 6.5h19v11h-19v-11ZM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6ZM5.8 12h.1M18.1 12h.1',
  banco: 'M3.5 9 12 4l8.5 5h-17ZM5.5 9v8.5M10 9v8.5M14 9v8.5M18.5 9v8.5M3.5 20.5h17M4.5 17.5h15',
  listo: 'm4.5 12.5 5 5L19.5 7',
  cerrar: 'm6 6 12 12M18 6 6 18',
  mas: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  atras: 'M19.5 12h-15M10.5 6l-6 6 6 6',
  adelante: 'M4.5 12h15M13.5 6l6 6-6 6',
  abajo: 'm6 9.5 6 6 6-6',
  derecha: 'm9.5 6 6 6-6 6',
  grafico: 'M4 4v16h16M8.5 16v-4M12.5 16V8M16.5 16v-6',
  libro: 'M12 6.5C10 5 7 4.5 3.5 4.7v13.6c3.5-.2 6.5.3 8.5 1.8 2-1.5 5-2 8.5-1.8V4.7C17 4.5 14 5 12 6.5ZM12 6.5v13.6',
  calendario: 'M4 5.5h16v15H4v-15ZM4 10h16M8.5 3v4.5M15.5 3v4.5M8 14h3',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6ZM9 14.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6Z',
  salir: 'M13.5 4H5v16h8.5M10 12h10.5M16.5 8l4 4-4 4',
  ojo: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z',
  oculto: 'M9.8 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.7M6 7.5A15.5 15.5 0 0 0 2.5 12S6 18.5 12 18.5a9.3 9.3 0 0 0 4.2-1M4 4l16 16',
  editar: 'M4.5 19.5l.8-4L16 4.8l3.2 3.2L8.5 18.7l-4 .8ZM13.5 7.3l3.2 3.2',
  borrar: 'M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l.8 14h9.4l.8-14M10.5 10.5v6M13.5 10.5v6',
  camara: 'M3.5 7.5h4L9 5h6l1.5 2.5h4v12h-17v-12ZM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  adjunto: 'm19.5 11.5-7.8 7.8a4.6 4.6 0 0 1-6.5-6.5l8.3-8.3a3 3 0 0 1 4.3 4.3l-8.2 8.2a1.5 1.5 0 0 1-2.1-2.1l7.3-7.3',
  alerta: 'M12 4 2.8 20h18.4L12 4ZM12 10v4.5M12 17.3v.1',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 11v5.5M12 7.7v.1',
  descargar: 'M12 4v11M7 10.5l5 5 5-5M4.5 20h15',
  subir: 'M12 15.5v-11M7 9l5-5 5 5M4.5 20h15',
  correo: 'M3 5.5h18v13H3v-13ZM3.5 6.5 12 13l8.5-6.5',
  telefono: 'M5 4h4l1.7 4.5-2.2 1.7a12 12 0 0 0 5.3 5.3l1.7-2.2L20 15v4c0 .8-.6 1.3-1.4 1.2C10.6 19.5 4.5 13.4 3.8 5.4 3.7 4.6 4.2 4 5 4Z',
  casa: 'M3.5 11.5 12 4l8.5 7.5M6 9.5V20h12V9.5M10 20v-5.5h4V20',
  maletin: 'M3.5 7.5h17v12h-17v-12ZM9 7.5V4.5h6v3M3.5 12.5h17',
  escudo: 'M12 3.5 19.5 6v5.5c0 4.5-3 7.7-7.5 9-4.5-1.3-7.5-4.5-7.5-9V6L12 3.5ZM8.8 12l2.3 2.3 4.2-4.3',
  copiar: 'M8.5 8.5h11v11h-11v-11ZM5.5 15.5h-1v-11h11v1',
  repetir: 'M4.5 11a7.5 7.5 0 0 1 13.3-4l2.2 2.5M20 4.5v5h-5M19.5 13a7.5 7.5 0 0 1-13.3 4L4 14.5M4 19.5v-5h5',
  pausa: 'M8.5 5v14M15.5 5v14',
  reanudar: 'M7.5 4.8 19 12 7.5 19.2V4.8Z',
  cocina: 'M5 9.5h14V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9.5ZM2.5 11.5H5M19 11.5h2.5M9 6.5c-1-1.2 1-1.8 0-3M13 6.5c-1-1.2 1-1.8 0-3M17 6.5c-1-1.2 1-1.8 0-3',
  paquete: 'M4 8.5 12 4l8 4.5v7.8L12 20.5l-8-4.2V8.5ZM4 8.5l8 4.3 8-4.3M12 12.8v7.7',
  nota: 'M4.5 4.5h15v10l-5 5h-10v-15ZM14.5 19.5v-5h5M8 9h8M8 12.5h4',
  regalo: 'M4 9h16v4H4V9ZM5.5 13h13v7.5h-13V13ZM12 9v11.5M12 9C9 9 7 7.8 7.5 5.7 8.1 3.3 11.5 4.5 12 9ZM12 9c3 0 5-1.2 4.5-3.3C15.9 3.3 12.5 4.5 12 9Z',
  balanza: 'M12 4v16M7.5 20h9M5 7.5h14M5 7.5l-2.5 6h5L5 7.5ZM19 7.5l-2.5 6h5l-2.5-6ZM2.5 13.5a2.5 2.5 0 0 0 5 0M16.5 13.5a2.5 2.5 0 0 0 5 0',
  puerta: 'M6 20.5v-17h12v17M3.5 20.5h17M14.5 12v.5',
  mano: 'M3.5 13.5 8 9l3.5 1h3a1.7 1.7 0 0 1 0 3.4H11M14.5 13l4.3-2.7a1.6 1.6 0 0 1 1.9 2.5L16 17.5H9.5L7 19.5',
  filtro: 'M4 6.5h16M7 12h10M10 17.5h4',
  puntos: 'M5.5 12h.1M12 12h.1M18.4 12h.1',
  plato: 'M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM2.5 5v5M2.5 13v6M21.5 5v14',
  llama: 'M12 3.5c.5 3.5 5.5 5.3 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1-3.7 2.3-5 .2 1.5 1 2.3 1.9 2.5C10.5 8.5 10.5 6 12 3.5Z',
  llave: 'M15.5 3.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 12l-8.5 8.5M6.5 17.5l2.5 2.5M16.5 7.5v.1',
  celular: 'M7 2.5h10v19H7v-19ZM11 18.5h2',
  megafono: 'M4 9.5v5h3.5L17 19V5L7.5 9.5H4ZM8 14.5l1.5 5.5h2.5l-1-4M19.5 10v4',
  sonido: 'M4 9.5v5h3.5l5 4.5V5l-5 4.5H4ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  refrescar: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9.5M20 4.5v5h-5',
};
const RELLENOS = {
  estrella: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8L12 3.2Z',
  'corazon-lleno': TRAZOS.corazon,
};

/** Un icono es adorno: el texto o el aria-label del botón dicen lo que hace. */
function Icono({ nombre, tamano, className = '' }) {
  const relleno = RELLENOS[nombre];
  return (
    <svg className={`icono ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={tamano ? { fontSize: tamano } : undefined}
      fill={relleno ? 'currentColor' : 'none'} stroke={relleno ? 'none' : 'currentColor'} strokeWidth={nombre === 'puntos' ? 3 : 1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d={relleno ?? TRAZOS[nombre]} />
    </svg>
  );
}

export default Icono;
