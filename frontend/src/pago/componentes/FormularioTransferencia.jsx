import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { orderService } from '../../pedidos/api/pedidos';
import './FormularioTransferencia.css';

const TIPOS = ['image/jpeg', 'image/png', 'application/pdf'];
const MAXIMO = 5 * 1024 * 1024;

const BANCO = {
  bank: 'Banco Simulado S.A.',
  accountNumber: '1234-5678-9012-3456',
  accountHolder: 'FOOD DELIVERY CORP'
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

  return (
    <div className="transfer-form">
      <div className="transfer-header">
        <h3>📱 Transferencia Bancaria</h3>
      </div>

      <div className="transfer-content">
        <div className="qr-section">
          <div className="qr-container">
            <QRCodeSVG
              value={`Banco: ${BANCO.bank}\nCuenta: ${BANCO.accountNumber}\nTitular: ${BANCO.accountHolder}\nMonto: $${total}\nReferencia: ${reference}`}
              size={180}
              level="M"
              marginSize={2}
            />
          </div>
          <p className="qr-instruction">Datos bancarios para tu transferencia</p>
        </div>

        <div className="bank-info-section">
          <h4>📋 Información para la Transferencia</h4>

          <div className="info-row">
            <span className="label">Banco:</span>
            <span className="value">{BANCO.bank}</span>
          </div>

          <div className="info-row">
            <span className="label">Número de Cuenta:</span>
            <span
              className={`value copyable ${copied === 'account' ? 'copied' : ''}`}
              onClick={() => handleCopy(BANCO.accountNumber, 'account')}
              title="Clic para copiar"
            >
              {BANCO.accountNumber} {copied === 'account' ? '✓' : '📋'}
            </span>
          </div>

          <div className="info-row">
            <span className="label">Titular:</span>
            <span className="value">{BANCO.accountHolder}</span>
          </div>

          <div className="info-row highlight">
            <span className="label">Monto:</span>
            <span className="value amount">${total} USD</span>
          </div>

          <div className="info-row highlight">
            <span className="label">Referencia:</span>
            <span
              className={`value copyable ${copied === 'reference' ? 'copied' : ''}`}
              onClick={() => handleCopy(reference, 'reference')}
              title="Clic para copiar"
            >
              {reference} {copied === 'reference' ? '✓' : '📋'}
            </span>
          </div>

          <div className="important-notice">
            ⚠️ <strong>Importante:</strong> Incluye la referencia en tu transferencia
          </div>
        </div>
      </div>

      <div className="upload-section">
        <h4>📎 Comprobante de Pago</h4>
        <p className="upload-description">
          Sube una captura o el PDF del comprobante (JPG, PNG o PDF, máximo 5 MB). Sin él no podemos confirmar tu pago.
        </p>
        <label className="file-upload-label">
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={handleFileUpload}
            disabled={uploading}
            aria-label="Comprobante de pago"
            style={{ display: 'none' }}
          />
          <span className="upload-button">
            📤 {uploading ? 'Subiendo...' : hasReceipt ? 'Cambiar Comprobante' : 'Subir Comprobante'}
          </span>
        </label>
        {error && <div className="important-notice" role="alert">❌ {error}</div>}
        {hasReceipt && !error && (
          <div className="upload-success">✅ Comprobante recibido. Estamos revisando tu pago</div>
        )}
      </div>

      <div className="transfer-notice">
        <div className="notice-icon">ℹ️</div>
        <div className="notice-content">
          <p>
            <strong>Prepararemos tu pedido cuando el restaurante confirme la transferencia.</strong>
          </p>
          <p>Te avisaremos en la app y por correo.</p>
        </div>
      </div>
    </div>
  );
};

export default FormularioTransferencia;
