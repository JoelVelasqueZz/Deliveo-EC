import Logo from './Logo';

function PieDePagina() {
  return (
    <footer className="pie">
      <div className="contenedor">
        <Logo tamano={24} />
        <p>Proyecto académico. Datos de ejemplo, sin relación con negocios reales.</p>
      </div>
    </footer>
  );
}

export default PieDePagina;
