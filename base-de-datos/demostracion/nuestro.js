// Qué filas son de la actividad de ejemplo, cómo se guardan, cómo se borran y cómo se comprueba que lo demás no cambió.
// Se reconocen por el final de su identificador, o porque cuelgan de un pedido de ejemplo: así no hace falta otra tabla.
const path = require('path');
const C = require('../comun');
const { MARCA, MARCA_ACCESO, instante } = require('./generar');
const { SUMAS_RESTAURANTE } = require(path.join(C.RAIZ, 'backend/ms3-pedidos/src/servicios/dinero'));

const marcada = (columna) => `RIGHT(${columna}::text, 12) = '${MARCA}'`;
const deAcceso = (columna) => `RIGHT(${columna}::text, 12) = '${MARCA_ACCESO}'`;

// Los pedidos hechos a mano nunca se tocan. Una liquidación o un recibo de efectivo puede mezclar los dos: se recalcula con los ajenos.
const conPedidos = (columna, cuales) => `EXISTS (SELECT 1 FROM orders o WHERE o.${columna} = t.id AND ${cuales('o.id')})`;
const ajeno = (id) => `NOT ${marcada(id)}`;
const soloNuestros = (columna) => `(${conPedidos(columna, marcada)} OR ${marcada('t.id')}) AND NOT ${conPedidos(columna, ajeno)}`;
const mezclados = (columna) => `${conPedidos(columna, ajeno)} AND ${conPedidos(columna, marcada)}`;
/** El cupón de un reclamo de ejemplo, salvo que ya se haya usado en un pedido hecho a mano. */
const CUPON_NUESTRO = `(${marcada('t.id')} OR EXISTS (SELECT 1 FROM order_issues i WHERE i.coupon_id = t.id AND ${marcada('i.order_id')}))
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.coupon_id = t.id AND ${ajeno('o.id')})
  AND NOT EXISTS (SELECT 1 FROM coupon_usage u WHERE u.coupon_id = t.id AND ${ajeno('COALESCE(u.order_id, u.id)')})`;

/** Las filas nuestras de cada tabla (t), en el orden en que se pueden borrar. */
const NUESTRO = {
  autenticacion: { users: marcada('t.id') },
  menu: { favorites: marcada('t.id') },
  pagos: { payments: `${marcada('t.order_id')} OR ${marcada('t.id')}`, saved_cards: marcada('t.id'), pending_events: marcada('t.order_id') },
  pedidos: {
    notifications: `${marcada('t.id')} OR ${marcada('t.related_order_id')}`,
    pending_events: marcada('t.order_id'),
    order_events: marcada('t.order_id'),
    courier_locations: marcada('t.courier_id'),
    coupon_usage: `${marcada('t.id')} OR ${marcada('t.order_id')}`,
    review_products: `EXISTS (SELECT 1 FROM reviews r WHERE r.id = t.review_id AND ${marcada('r.order_id')})`,
    reviews: marcada('t.order_id'),
    order_issues: marcada('t.order_id'),
    order_item_extras: `EXISTS (SELECT 1 FROM order_items i WHERE i.id = t.order_item_id AND ${marcada('i.order_id')})`,
    order_items: marcada('t.order_id'),
    order_status_history: marcada('t.order_id'),
    orders: marcada('t.id'),
    settlements: soloNuestros('settlement_id'),
    courier_cash_receipts: soloNuestros('cash_receipt_id'),
    coupons: CUPON_NUESTRO,
    addresses: `${marcada('t.id')} AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.address_id = t.id AND ${ajeno('o.id')})`,
  },
};

/** Una huella de cada tabla sin contar lo nuestro. La segunda recibe la primera, para comparar lo mismo.
 * Lo único que puede cambiar es el contador de usos de un cupón y lo mezclado. */
const huella = async (clientes, tambien = {}, antes = null) => {
  const una = { tablas: {}, mezclado: antes?.mezclado ?? {} };
  if (!antes) {
    for (const [tabla, columna] of [['settlements', 'settlement_id'], ['courier_cash_receipts', 'cash_receipt_id']]) {
      una.mezclado[tabla] = (await clientes.pedidos.query(`SELECT t.id FROM ${tabla} t WHERE ${mezclados(columna)}`)).rows.map((r) => r.id);
    }
  }
  for (const parte of C.PARTES) {
    for (const tabla of C.REPARTO[parte].tablas) {
      const mezcladas = una.mezclado[tabla] ?? [];
      const nuestras = [NUESTRO[parte][tabla], tambien[parte]?.[tabla], mezcladas.length > 0 && `t.id IN (${mezcladas.map((id) => `'${id}'`)})`].filter(Boolean);
      const { rows: [r] } = await clientes[parte].query(
        `SELECT COUNT(*)::int AS filas, COALESCE(SUM(('x' || SUBSTR(MD5((to_jsonb(t) - 'current_uses')::text), 1, 15))::bit(60)::bigint), 0)::text AS suma
         FROM ${tabla} t WHERE NOT COALESCE(${nuestras.length > 0 ? nuestras.map((n) => `(${n})`).join(' OR ') : 'false'}, false)`);
      una.tablas[`${parte}.${tabla}`] = `${r.filas} filas, ${r.suma}`;
    }
  }
  return una;
};
const diferencias = (antes, despues) => Object.keys(antes.tablas).filter((t) => antes.tablas[t] !== despues.tablas[t]);

/** Borra la actividad. Las cuentas para entrar se quedan. */
const borrarActividad = async (clientes) => {
  const { pedidos } = clientes;
  await pedidos.query(`UPDATE coupons c SET current_uses = GREATEST(0, c.current_uses - u.veces)
    FROM (SELECT t.coupon_id, COUNT(*)::int AS veces FROM coupon_usage t WHERE ${NUESTRO.pedidos.coupon_usage} GROUP BY t.coupon_id) u WHERE c.id = u.coupon_id`);
  // Lo mezclado se separa antes: después de borrar los pedidos ya no se sabría cuáles eran
  const ids = async (tabla, columna) => (await pedidos.query(`SELECT t.id FROM ${tabla} t WHERE ${mezclados(columna)}`)).rows.map((r) => r.id);
  const semanas = await ids('settlements', 'settlement_id');
  const recibos = await ids('courier_cash_receipts', 'cash_receipt_id');
  const listas = {}; // también se deciden antes, porque dependen unas de otras
  for (const tabla of ['settlements', 'courier_cash_receipts', 'coupons', 'addresses']) {
    listas[tabla] = (await pedidos.query(`SELECT t.id FROM ${tabla} t WHERE ${NUESTRO.pedidos[tabla]}`)).rows.map((r) => r.id);
  }
  for (const parte of C.PARTES) {
    for (const [tabla, cuales] of Object.entries(NUESTRO[parte])) {
      if (parte === 'pedidos' && listas[tabla]) await pedidos.query(`DELETE FROM ${tabla} WHERE id = ANY($1::uuid[])`, [listas[tabla]]);
      else await clientes[parte].query(`DELETE FROM ${tabla} t WHERE ${cuales}`);
    }
  }
  for (const id of semanas) {
    const campos = 'orders_count, sales, discounts, tax, commission, courier_cost, payout, cash_collected, amount';
    await pedidos.query(`UPDATE settlements SET (${campos}) = (SELECT ${SUMAS_RESTAURANTE} FROM orders WHERE settlement_id = $1) WHERE id = $1`, [id]);
  }
  for (const id of recibos) {
    await pedidos.query(`UPDATE courier_cash_receipts SET (amount, orders_count) =
      (SELECT SUM(total - courier_fee - tip_amount), COUNT(*)::int FROM orders WHERE cash_receipt_id = $1) WHERE id = $1`, [id]);
  }
};

const ES_FECHA = /(_at|_for|_until|last_login|estimated_delivery)$/;
const enTexto = (fila) => Object.fromEntries(Object.entries(fila).map(([columna, valor]) => [columna, ES_FECHA.test(columna) && typeof valor === 'number' ? instante(valor) : valor]));

/** Inserta de una vez todas las filas de una tabla. Las columnas que no se dan quedan con su valor por defecto. */
const insertar = async (cliente, tabla, filas) => {
  if (filas.length === 0) return;
  const columnas = Object.keys(filas[0]).join(', ');
  await cliente.query(`INSERT INTO ${tabla} (${columnas}) SELECT ${columnas} FROM jsonb_populate_recordset(NULL::${tabla}, $1::jsonb)`, [JSON.stringify(filas.map(enTexto))]);
};

/** Las sumas de cada semana, con el mismo código que cierra las de verdad, sobre los pedidos que se van a guardar. */
const sumarSemanas = async (cliente, pedidos, ahora) => (await cliente.query(
  `SELECT restaurant_id, DATE_TRUNC('week', delivered_at)::date::text AS week_start, ${SUMAS_RESTAURANTE}
   FROM jsonb_populate_recordset(NULL::orders, $1::jsonb)
   WHERE status = 'delivered' AND DATE_TRUNC('week', delivered_at) < DATE_TRUNC('week', $2::timestamp - INTERVAL '5 minutes')
   GROUP BY 1, 2 ORDER BY 2, 1`, [JSON.stringify(pedidos.map(enTexto)), instante(ahora)])).rows;

module.exports = { NUESTRO, marcada, deAcceso, huella, diferencias, borrarActividad, insertar, sumarSemanas };
