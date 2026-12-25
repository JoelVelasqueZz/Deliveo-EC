import { useState, useEffect, useCallback } from 'react';
import Dialogo from './Dialogo';
import { DIAS } from '../utilidades/estado-restaurante';
import { dinero, fechaCorta, mensajeDe } from '../utilidades/formato';
import '../estilos/paneles.css';
import './EditorCupones.css';

const NUEVO = {
  code: '', name: '', description: '', type: 'percentage', value: '', min_amount: '', max_discount: '', cuando: '',
  valid_from: '', valid_until: '', max_uses_per_user: '1', max_uses_total: '', restaurant_id: '', first_purchase: false
};
const texto = (v) => (v === null || v === undefined ? '' : String(+v));
const aFormulario = (c) => ({
  ...NUEVO, code: c.code, name: c.name, description: c.description ?? '', type: c.type, value: texto(c.value), min_amount: texto(c.min_amount), max_discount: texto(c.max_discount),
  cuando: c.is_weekend_only ? 'weekend' : texto(c.day_of_week), valid_from: c.valid_from ?? '', valid_until: c.valid_until ?? '',
  max_uses_per_user: texto(c.max_uses_per_user), max_uses_total: texto(c.max_uses_total)
});
const numero = (v) => (v === '' ? null : Number(v));
const aCupon = (f) => ({
  code: f.code, name: f.name, description: f.description || null, type: f.type, value: numero(f.value), min_amount: numero(f.min_amount), max_discount: numero(f.max_discount),
  day_of_week: ['', 'weekend'].includes(f.cuando) ? null : Number(f.cuando), is_weekend_only: f.cuando === 'weekend',
  valid_from: f.valid_from || null, valid_until: f.valid_until || null, max_uses_per_user: numero(f.max_uses_per_user), max_uses_total: numero(f.max_uses_total),
  restaurant_id: f.restaurant_id || null, first_purchase: f.first_purchase
});

const DESCUENTO = { percentage: (c) => `${+c.value} %`, fixed: (c) => dinero(c.value), free_shipping: () => 'Envío gratis' };
const cuandoVale = (c) => [
  c.is_weekend_only ? 'Sábados y domingos' : c.day_of_week !== null ? DIAS[c.day_of_week] : 'Todos los días',
  c.valid_from && `desde el ${fechaCorta(`${c.valid_from}T12:00:00-05:00`)}`,
  c.valid_until && `hasta el ${fechaCorta(`${c.valid_until}T12:00:00-05:00`)}`
].filter(Boolean).join(', ');
const vencido = (c) => c.valid_until && new Date(`${c.valid_until}T23:59:59-05:00`) < Date.now();

/** Lista, creación y cambios de cupones. "restaurantes" solo lo pasa el administrador: puede elegir de quién es cada uno. */
function EditorCupones({ cupones, restaurantes }) {
  const [lista, setLista] = useState(null);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [formulario, setFormulario] = useState(null); // { id?, campos }
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const deQuien = (c) => (c.restaurant_id ? restaurantes?.find((r) => r.id === c.restaurant_id)?.name ?? 'Restaurante' : 'Plataforma');

  const cargar = useCallback(async () => {
    try {
      setLista((await cupones.getAll()).coupons);
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeDe(err, 'No se pudieron cargar los cupones') });
    }
  }, [cupones]);
  useEffect(() => { cargar(); }, [cargar]);

  const hacer = async (accion, alFallar) => {
    setOcupado(true);
    try {
      const { message } = await accion();
      setAviso({ tipo: 'success', texto: message });
      setFormulario(null);
      await cargar();
    } catch (err) {
      alFallar(mensajeDe(err, 'No se pudo guardar el cupón'));
    } finally {
      setOcupado(false);
    }
  };
  const guardar = () => {
    const { id, campos } = formulario;
    hacer(() => (id ? cupones.update(id, aCupon(campos)) : cupones.create(aCupon(campos))), setError);
  };
  const abrir = (cupon) => { setError(''); setFormulario(cupon ? { id: cupon.id, campos: aFormulario(cupon) } : { campos: NUEVO }); };

  const f = formulario?.campos;
  const poner = (nombre, valor) => setFormulario({ ...formulario, campos: { ...f, [nombre]: valor } });
  const campo = (nombre, etiqueta, opciones = {}) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`k-${nombre}`}>{etiqueta}</label>
      <input id={`k-${nombre}`} className="form-input" value={f[nombre]} onChange={(e) => poner(nombre, e.target.value)} {...opciones} />
    </div>
  );
  const MONTO = { type: 'number', min: 0, max: 500, step: '0.01' };

  return (
    <>
      {aviso && <div className={`alert alert-${aviso.tipo}`} role="status"><span>{aviso.tipo === 'error' ? '⚠️' : '✅'}</span><p>{aviso.texto}</p></div>}
      <section className="panel-card">
        <div className="panel-row">
          <h2>🎟️ {lista ? `${lista.length} ${lista.length === 1 ? 'cupón' : 'cupones'}` : 'Cargando...'}</h2>
          <button className="btn btn-primary" onClick={() => abrir()}>➕ Nuevo cupón</button>
        </div>
        <div className="coupon-admin-list">
          {(lista ?? []).map((c) => (
            <article key={c.id} className={`coupon-admin ${c.active && !vencido(c) ? '' : 'off'}`}>
              <strong className="coupon-admin-value">{DESCUENTO[c.type](c)}</strong>
              <div className="coupon-admin-text">
                <p><code>{c.code}</code> {c.name} {!c.active && <span className="badge badge-warning">Apagado</span>} {vencido(c) && <span className="badge badge-error">Vencido</span>}</p>
                <p className="form-hint">
                  {restaurantes && <><strong>{deQuien(c)}</strong> · </>}{cuandoVale(c)}
                  {Number(c.min_amount) > 0 && ` · compra mínima ${dinero(c.min_amount)}`}{c.max_discount && ` · hasta ${dinero(c.max_discount)}`}
                  {c.trigger_type === 'first_purchase' && ' · solo primera compra'}
                </p>
                <p className="form-hint">{c.current_uses} {c.current_uses === 1 ? 'uso' : 'usos'}{c.max_uses_total && ` de ${c.max_uses_total}`} · {c.max_uses_per_user} por persona</p>
              </div>
              <div className="coupon-admin-actions">
                <button className="btn btn-outline btn-sm" onClick={() => abrir(c)}>✏️ Editar</button>
                <button className="btn btn-outline btn-sm" disabled={ocupado} onClick={() => hacer(() => cupones.update(c.id, { active: !c.active }), (t) => setAviso({ tipo: 'error', texto: t }))}>{c.active ? 'Apagar' : 'Encender'}</button>
              </div>
            </article>
          ))}
          {lista?.length === 0 && <p className="form-hint">Todavía no hay cupones.</p>}
        </div>
      </section>

      {formulario && (
        <Dialogo titulo={formulario.id ? `Editar ${f.code}` : 'Nuevo cupón'} confirmar="Guardar" ocupado={ocupado} error={error} onCerrar={() => setFormulario(null)} onEnviar={guardar}>
          {!formulario.id && (
            <>
              {restaurantes && (
                <div className="form-group">
                  <label className="form-label" htmlFor="k-owner">¿Quién lo ofrece y lo paga? *</label>
                  <select id="k-owner" className="form-input" value={f.restaurant_id} onChange={(e) => setFormulario({ campos: { ...f, restaurant_id: e.target.value, first_purchase: false } })}>
                    <option value="">La plataforma, en todos los restaurantes</option>
                    {restaurantes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
              )}
              <div className="form-row">
                {campo('code', 'Código *', { required: true, maxLength: 20, pattern: '[A-Za-z0-9]{3,20}', title: 'De 3 a 20 letras y números', placeholder: 'Ej: AHORRA10' })}
                <div className="form-group">
                  <label className="form-label" htmlFor="k-type">Tipo *</label>
                  <select id="k-type" className="form-input" value={f.type} onChange={(e) => poner('type', e.target.value)}>
                    <option value="percentage">Porcentaje</option>
                    <option value="fixed">Monto fijo</option>
                    <option value="free_shipping">Envío gratis</option>
                  </select>
                </div>
              </div>
            </>
          )}
          {campo('name', 'Nombre *', { required: true, maxLength: 100 })}
          {campo('description', 'Descripción', { maxLength: 300 })}
          <div className="form-row">
            {f.type === 'percentage' && campo('value', 'Descuento (%) *', { type: 'number', min: 1, max: 100, step: '0.01', required: true })}
            {f.type === 'percentage' && campo('max_discount', 'Descuento máximo ($)', { ...MONTO, min: 0.01, placeholder: 'Sin tope' })}
            {f.type === 'fixed' && campo('value', 'Descuento ($) *', { ...MONTO, min: 0.01, required: true })}
            {campo('min_amount', 'Compra mínima ($)', { ...MONTO, placeholder: 'Sin mínimo' })}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="k-when">¿Qué días?</label>
            <select id="k-when" className="form-input" value={f.cuando} onChange={(e) => poner('cuando', e.target.value)}>
              <option value="">Todos los días</option>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{DIAS[d]}</option>)}
              <option value="weekend">Sábados y domingos</option>
            </select>
          </div>
          <div className="form-row">
            {campo('valid_from', 'Desde', { type: 'date' })}
            {campo('valid_until', 'Hasta', { type: 'date' })}
          </div>
          <div className="form-row">
            {campo('max_uses_per_user', 'Usos por persona *', { type: 'number', min: 1, max: 100, required: true })}
            {campo('max_uses_total', 'Usos en total', { type: 'number', min: 1, max: 100000, placeholder: 'Sin límite' })}
          </div>
          {restaurantes && !formulario.id && !f.restaurant_id && (
            <label className="coupon-first"><input type="checkbox" checked={f.first_purchase} onChange={(e) => poner('first_purchase', e.target.checked)} /> Solo para la primera compra</label>
          )}
          <p className="form-hint">{restaurantes ? 'El descuento lo paga quien ofrece el cupón.' : 'El descuento sale de lo que recibes por cada pedido, y también baja la comisión.'}</p>
        </Dialogo>
      )}
    </>
  );
}

export default EditorCupones;
