import escribirExcel from 'write-excel-file/browser';
import { STATUS_LABELS, localDate } from './estado-pedido';

const DOLARES = '"$"#,##0.00';
const PORCENTAJE = '0.00"%"';
const METODOS = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' };

const formatCurrency = (value) => `$${parseFloat(value).toFixed(2)}`;
const formatDate = (dateString) => (dateString ? new Date(dateString).toLocaleDateString('es-ES') : 'N/A');

// ============================================
// PIEZAS COMUNES
// ============================================
const celda = (valor, formato) => {
  if (valor === undefined || valor === null || valor === '' || Number.isNaN(valor)) return null;
  return formato && typeof valor === 'number' ? { value: valor, format: formato } : valor;
};

/** El ancho de cada columna sale de su texto más largo, para no abrir el archivo con todo cortado. */
const anchos = (filas) => Array.from({ length: Math.max(...filas.map((f) => f.length)) }, (_, i) => ({
  width: Math.min(45, 3 + Math.max(8, ...filas.filter((f) => f.length > 1).map((f) => String(f[i]?.value ?? f[i] ?? '').length)))
}));

const hoja = (sheet, filas) => ({ sheet, data: filas, columns: anchos(filas) });

/** Títulos y pares "dato: valor". El tercer elemento de una fila, si lo hay, es el formato del valor. */
const hojaResumen = (sheet, filas) => hoja(sheet, filas.map(([titulo, ...valor]) => [celda(titulo), ...(valor.length ? [celda(...valor)] : [])]));

/** columnas: [encabezado, valor de la fila, formato] */
const hojaTabla = (sheet, datos, columnas) => hoja(sheet, [
  columnas.map(([titulo]) => ({ value: titulo, fontWeight: 'bold' })),
  ...datos.map((fila, i) => columnas.map(([, valor, formato]) => celda(valor(fila, i), formato)))
]);

const descargar = (nombre, hojas) => escribirExcel(hojas).toFile(nombre);

// ============================================
// REPORTES
// ============================================
export const generateSalesReportExcel = (data, totals, filters) => descargar(`reporte-ventas-${localDate()}.xlsx`, [
  hojaResumen('Resumen', [
    ['REPORTE DE VENTAS'],
    [''],
    ['Filtros Aplicados:'],
    ['Restaurante:', filters.restaurant],
    ['Fecha Inicio:', filters.startDate],
    ['Fecha Fin:', filters.endDate],
    ['Agrupación:', filters.groupBy],
    [''],
    ['RESUMEN GENERAL'],
    ['Total de Pedidos', totals.totalOrders],
    ['Ingresos Totales', formatCurrency(totals.totalRevenue)],
    ['Ticket Promedio', formatCurrency(totals.averageOrderValue || 0)],
    ['Pedidos Entregados', totals.deliveredOrders],
    ['Pedidos Cancelados', totals.cancelledOrders]
  ]),
  hojaTabla('Detalle por Período', data, [
    ['Período', (r) => r.period],
    ['Total Pedidos', (r) => parseInt(r.total_orders)],
    ['Ingresos', (r) => parseFloat(r.total_revenue), DOLARES],
    ['Ticket Promedio', (r) => parseFloat(r.average_order_value || 0), DOLARES],
    ['Entregados', (r) => parseInt(r.delivered_orders)],
    ['Cancelados', (r) => parseInt(r.cancelled_orders)]
  ])
]);

export const generateProductsReportExcel = (data, totals, filters) => descargar(`reporte-productos-${localDate()}.xlsx`, [
  hojaResumen('Resumen', [
    ['REPORTE DE PRODUCTOS MÁS VENDIDOS'],
    [''],
    ['Filtros Aplicados:'],
    ['Restaurante:', filters.restaurant],
    ['Fecha Inicio:', filters.startDate],
    ['Fecha Fin:', filters.endDate],
    ['Límite:', filters.limit],
    ...(filters.categoryId ? [['Categoría ID:', filters.categoryId]] : []),
    [''],
    ['RESUMEN GENERAL'],
    ['Total de Productos', totals.totalProducts],
    ['Unidades Vendidas', totals.totalQuantitySold],
    ['Ingresos Totales', formatCurrency(totals.totalRevenue)]
  ]),
  hojaTabla('Productos', data, [
    ['#', (r, i) => i + 1],
    ['Producto', (r) => r.name],
    ['Categoría', (r) => r.category],
    ['Precio Unitario', (r) => parseFloat(r.price), DOLARES],
    ['Cantidad Vendida', (r) => parseInt(r.total_quantity)],
    ['Ingresos', (r) => parseFloat(r.total_revenue), DOLARES],
    ['% de Ingresos', (r) => parseFloat(r.revenue_percentage), PORCENTAJE],
    ['Pedidos', (r) => parseInt(r.order_count)]
  ])
]);

export const generateCustomersReportExcel = (data, totals, filters) => descargar(`reporte-clientes-${localDate()}.xlsx`, [
  hojaResumen('Resumen', [
    ['REPORTE DE CLIENTES'],
    [''],
    ['Filtros Aplicados:'],
    ['Restaurante:', filters.restaurant],
    ['Fecha Inicio:', filters.startDate],
    ['Fecha Fin:', filters.endDate],
    ['Tipo:', filters.type],
    [''],
    ['RESUMEN GENERAL'],
    ['Total de Clientes', totals.totalCustomers],
    ['Pedidos Totales', totals.totalOrders],
    ['Ingresos Totales', formatCurrency(totals.totalRevenue)]
  ]),
  hojaTabla('Clientes', data, [
    ['Nombre', (r) => r.name],
    ['Email', (r) => r.email],
    ['Teléfono', (r) => r.phone || 'N/A'],
    ['Estado', (r) => (r.is_active ? 'Activo' : 'Inactivo')],
    ['Total Pedidos', (r) => parseInt(r.total_orders || 0)],
    ['Total Gastado', (r) => parseFloat(r.total_spent || 0), DOLARES],
    ['Pedido Promedio', (r) => parseFloat(r.average_order || 0), DOLARES],
    ['Último Pedido', (r) => formatDate(r.last_order)]
  ])
]);

export const generateFinancialReportExcel = (data, filters) => {
  const metodos = Object.entries(data.paymentMethods || {});
  return descargar(`reporte-financiero-${filters.year}-${String(filters.month).padStart(2, '0')}.xlsx`, [
    hojaResumen('Resumen Financiero', [
      ['REPORTE FINANCIERO'],
      [''],
      ['Período:'],
      ['Mes:', filters.month],
      ['Año:', filters.year],
      [''],
      ['RESUMEN FINANCIERO'],
      ['Ingresos Brutos', parseFloat(data.grossRevenue), DOLARES],
      ['Costos de Envío', parseFloat(data.shippingRevenue), DOLARES],
      ['IVA Recaudado', parseFloat(data.taxCollected), DOLARES],
      ['Ingresos Netos', parseFloat(data.netRevenue), DOLARES],
      ['Total de Pedidos', data.totalOrders]
    ]),
    ...(metodos.length ? [hojaTabla('Métodos de Pago', metodos, [
      ['Método de Pago', ([metodo]) => METODOS[metodo] || metodo],
      ['Cantidad de Pedidos', ([, info]) => info.count],
      ['Ingresos', ([, info]) => parseFloat(info.revenue), DOLARES],
      ['% del Total', ([, info]) => parseFloat(((info.revenue / data.grossRevenue) * 100).toFixed(2)), PORCENTAJE]
    ])] : [])
  ]);
};

export const generateOrdersByStatusExcel = (data, totals, filters) => descargar(`reporte-pedidos-estado-${localDate()}.xlsx`, [
  hojaResumen('Resumen', [
    ['REPORTE DE PEDIDOS POR ESTADO'],
    [''],
    ['Filtros Aplicados:'],
    ['Restaurante:', filters.restaurant],
    ['Fecha Inicio:', filters.startDate],
    ['Fecha Fin:', filters.endDate],
    [''],
    ['RESUMEN GENERAL'],
    ['Total de Pedidos', totals.totalOrders],
    ['Ingresos Totales', formatCurrency(totals.totalRevenue)],
    ['Tiempo Promedio de Entrega', `${totals.avgDeliveryHours} hrs`]
  ]),
  hojaTabla('Por Estado', data, [
    ['Estado', (r) => STATUS_LABELS[r.status] || r.status],
    ['Cantidad', (r) => parseInt(r.count)],
    ['Porcentaje', (r) => `${parseFloat(r.percentage)}%`],
    ['Ingresos', (r) => parseFloat(r.revenue || 0), DOLARES]
  ])
]);

export const generateRestaurantsReportExcel = (data, totals, filters) => {
  const montos = ['sales', 'discounts', 'tax', 'delivery_fees', 'total', 'commission', 'restaurant_payout', 'courier_earnings', 'platform_net'];
  const fila = (nombre, r) => [nombre, r.orders, ...montos.map((c) => Number(r[c]))];
  return descargar(`reporte-restaurantes-${localDate()}.xlsx`, [
    hoja('Restaurantes', [
      ['REPORTE POR RESTAURANTE'], [''], ['Desde:', filters.startDate], ['Hasta:', filters.endDate], ['Restaurante:', filters.restaurant], [''],
      ['Restaurante', 'Pedidos', 'Productos', 'Descuentos', 'IVA', 'Envíos', 'Total cobrado', 'Comisión', 'Para el restaurante', 'Para repartidores', 'Para la plataforma'],
      ...data.map((r) => fila(r.name, r)),
      fila('TOTAL', totals)
    ].map((f) => f.map((v) => celda(v))))
  ]);
};

// ============================================
// EXPORTAR DATOS A CSV (genérico)
// ============================================
const campoCsv = (valor) => {
  // Un texto que empieza por = + - @ se ejecutaría como fórmula al abrir el archivo
  const texto = typeof valor === 'string' && /^[=+\-@]/.test(valor) ? `'${valor}` : typeof valor === 'boolean' ? String(valor).toUpperCase() : String(valor ?? '');
  return /[",\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
};

export const textoCsv = (data) => {
  const columnas = [...new Set(data.flatMap((fila) => Object.keys(fila)))];
  // La marca del inicio (BOM) hace que Excel lea bien las tildes
  return `\uFEFF${[columnas, ...data.map((fila) => columnas.map((c) => fila[c]))].map((l) => l.map(campoCsv).join(',')).join('\n')}`;
};

export const exportToCSV = (data, filename) => {
  const enlace = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([textoCsv(data)], { type: 'text/csv;charset=utf-8' })),
    download: `${filename}.csv`
  });
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
};
