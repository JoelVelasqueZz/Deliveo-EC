import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { orderService } from '../../pedidos/api/pedidos';
import Icono from '../../compartido/componentes/Icono';
import Mensaje from '../../compartido/componentes/Mensaje';
import './FormularioTransferencia.css';

const TIPOS = ['image/jpeg', 'image/png', 'application/pdf'];
const MAXIMO = 5 * 1024 * 1024;

const BANCO = {
  bank: 'Banco Simulado S.A.',
  accountNumber: '1234-5678-9012-3456',
  accountHolder: 'Deliveo EC'
};

const FormularioTransferencia = ({ amount, orderId, hasReceipt, onUploaded }) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const reference = `ORD-${orderId.slice(0, 8).toUpperCase()}`;
  const total = amount.toFixed(2);

  const handleCopy = async (text, field) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(field);
      setTimeout(() => setCopied(''), 2000);
    } catch (err) {
      console.error('No se pudo copiar:', err?.message);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;

    setError('');
    if (!TIPOS.includes(file.type)) {
      setError('El comprobante debe ser JPG, PNG o PDF');
      return;
    }
    if (file.size > MAXIMO) {
      setError('El archivo no debe superar los 5 MB');
      return;
    }

    try {
      setUploading(true);
      await orderService.uploadReceipt(orderId, file);
      await onUploaded();
    } catch (err) {
      console.error('Error al subir el comprobante:', err?.message);
      setError(err.response?.data?.error || 'No se pudo subir el comprobante. Inténtalo de nuevo');
    } finally {
      setUploading(false);
    }
  };

  const copiar = (texto, campo) => (
    <button type="button" className="transferencia-copiar" onClick={() => handleCopy(texto, campo)} aria-label={`Copiar ${texto}`}>
      {texto} <Icono nombre={copied === campo ? 'listo' : 'copiar'} />
    </button>
  );

  return (
    <section className="caja transferencia">
      <h2>Haz la transferencia</h2>
      <div className="transferencia-datos">
        <QRCodeSVG value={`Banco: ${BANCO.bank}\nCuenta: ${BANCO.accountNumber}\nTitular: ${BANCO.accountHolder}\nMonto: $${total}\nReferencia: ${reference}`} size={148} level="M" marginSize={0} title="Datos de la transferencia" />
        <dl className="filas">
          <div><dt>Banco</dt><dd>{BANCO.bank}</dd></div>
          <div><dt>Cuenta</dt><dd>{copiar(BANCO.accountNumber, 'account')}</dd></div>
          <div><dt>Titular</dt><dd>{BANCO.accountHolder}</dd></div>
          <div><dt>Referencia</dt><dd>{copiar(reference, 'reference')}</dd></div>
          <div className="total"><dt>Monto</dt><dd>${total}</dd></div>
        </dl>
      </div>
      <p className="form-hint">Incluye la referencia en tu transferencia para que podamos encontrarla.</p>

      <h3>Sube el comprobante</h3>
      <p className="form-hint">Una captura o el PDF (JPG, PNG o PDF, máximo 5 MB). Sin él no podemos confirmar tu pago.</p>
      <label className={`btn btn-block ${hasReceipt ? 'btn-outline' : 'btn-primary'}`}>
        <input type="file" className="visually-hidden" accept="image/jpeg,image/png,application/pdf" onChange={handleFileUpload} disabled={uploading} aria-label="Comprobante de pago" />
        <Icono nombre="subir" /> {uploading ? 'Subiendo...' : hasReceipt ? 'Cambiar comprobante' : 'Subir comprobante'}
      </label>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {hasReceipt && !error && <Mensaje tipo="success">Comprobante recibido. Estamos revisando tu pago.</Mensaje>}
      <p className="form-hint">Prepararemos tu pedido cuando se confirme la transferencia. Te avisaremos en la app y por correo.</p>
    </section>
  );
};

export default FormularioTransferencia;
