/** Una fila con icono, nombre y valor de la tarjeta de un pedido. */
function Dato({ icono, nombre, children, clase = '', accion }) {
  return (
    <div className={`info-row ${clase}`}>
      <span className="icon">{icono}</span>
      <div>
        <span className="label">{nombre}</span>
        <span className="value">{children}</span>
      </div>
      {accion}
    </div>
  );
}

export default Dato;
