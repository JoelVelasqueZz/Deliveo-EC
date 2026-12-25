import { useState, useEffect } from 'react';
import { reportService } from '../api/reportes';
import { restaurantService } from '../api/restaurantes';
import {
  generateSalesReportPDF,
  generateProductsReportPDF,
  generateCustomersReportPDF,
  generateFinancialReportPDF,
  generateOrdersByStatusReportPDF,
  generateRestaurantsReportPDF
} from '../utilidades/generar-pdf';
import {
  generateSalesReportExcel,
  generateProductsReportExcel,
  generateCustomersReportExcel,
  generateFinancialReportExcel,
  generateOrdersByStatusExcel,
  generateRestaurantsReportExcel,
  exportToCSV
} from '../utilidades/generar-excel';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { STATUS_LABELS, localDate } from '../utilidades/estado-pedido';
import Icono from '../../compartido/componentes/Icono';
import { Cargando, Vacio } from '../../compartido/componentes/Vacio';
import { avisar } from '../../compartido/utilidades/avisos';
import { dinero, fechaCorta } from '../../compartido/utilidades/formato';
import './Reportes.css';

const METODOS = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' };
const TIPOS = [
  ['sales', 'Ventas'], ['products', 'Productos más vendidos'], ['customers', 'Clientes'], ['financial', 'Ingresos del mes'], ['status', 'Pedidos por estado'], ['restaurants', 'Por restaurante y comisión']
];

const Cifras = ({ datos }) => <dl className="cifras">{datos.map(([nombre, valor]) => <div key={nombre}><dt>{nombre}</dt><dd>{valor}</dd></div>)}</dl>;

/** Una tabla: "columnas" es [título, valor(fila), esNúmero]. La primera columna es el nombre de la fila. */
const Tabla = ({ columnas, filas, total }) => (
  <div className="table-container">
    <table className="data-table apilable">
      <thead><tr>{columnas.map(([titulo, , numero]) => <th key={titulo} className={numero ? 'numero' : ''}>{titulo}</th>)}</tr></thead>
      <tbody>
        {filas.map((fila, i) => <tr key={i}>{columnas.map(([titulo, valor, numero], c) => <td key={titulo} className={c === 0 ? 'todo' : numero ? 'numero' : ''} data-l={c === 0 ? undefined : titulo}>{c === 0 ? <strong>{valor(fila, i)}</strong> : valor(fila, i)}</td>)}</tr>)}
        {total && <tr className="total">{columnas.map(([titulo, valor, numero], c) => <td key={titulo} className={c === 0 ? 'todo' : numero ? 'numero' : ''} data-l={c === 0 ? undefined : titulo}><strong>{c === 0 ? 'Total' : valor(total)}</strong></td>)}</tr>}
      </tbody>
    </table>
  </div>
);

/** Barras para comparar cantidades. Cada una lleva su nombre y su valor escritos: el color no dice nada por sí solo. */
const Barras = ({ titulo, filas }) => {
  const mayor = Math.max(...filas.map(([, valor]) => valor), 0) || 1;
  return (
    <figure className="grafico">
      <figcaption>{titulo}</figcaption>
      <ul className="barras">
        {filas.map(([nombre, valor, texto]) => <li key={nombre}><span>{nombre}</span><i><b style={{ width: `${(valor / mayor) * 100}%` }} /></i><strong>{texto}</strong></li>)}
      </ul>
    </figure>
  );
};

const Punto = ({ active, payload }) => (active && payload?.length ? (
  <div className="grafico-dato"><strong>{dinero(payload[0].value)}</strong><span>{payload[0].payload.period}</span><span>{payload[0].payload.total_orders} pedidos</span></div>
) : null);

const Reportes = () => {
  // Estados
  const [selectedReport, setSelectedReport] = useState('');
  const [loading, setLoading] = useState(false);
  const [reportData, guardarReporte] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [restaurantId, setRestaurantId] = useState(''); // vacío: toda la plataforma
  // El reporte recuerda de qué restaurante es, también en los archivos que se descargan
  const setReportData = (reporte) => guardarReporte(reporte && {
    ...reporte, filters: { ...reporte.filters, restaurant: restaurants.find((r) => r.id === restaurantId)?.name ?? 'Todos' }
  });
  const [categories, setCategories] = useState([]);

  // Filtros para cada tipo de reporte
  const [salesFilters, setSalesFilters] = useState({
    startDate: localDate(30),
    endDate: localDate(),
    groupBy: 'daily'
  });

  const [productsFilters, setProductsFilters] = useState({
    startDate: localDate(30),
    endDate: localDate(),
    limit: 10,
    categoryId: ''
  });

  const [customersFilters, setCustomersFilters] = useState({
    startDate: localDate(30),
    endDate: localDate(),
    type: 'all'
  });

  const [financialFilters, setFinancialFilters] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear()
  });

  const [statusFilters, setStatusFilters] = useState({
    startDate: localDate(30),
    endDate: localDate()
  });

  // Cargar categorías al montar el componente
  useEffect(() => {
    restaurantService.getAll().then((datos) => setRestaurants(datos.restaurants)).catch((error) => console.error('Error al cargar restaurantes:', error));
  }, []);
  useEffect(() => {
    reportService.getCategories(restaurantId).then((datos) => setCategories(datos.categories || [])).catch((error) => console.error('Error al cargar categorías:', error));
  }, [restaurantId]);

  // ========================================
  // GENERACIÓN RÁPIDA DE REPORTES
  // ========================================
  const generateQuickReport = async (type) => {
    const today = localDate();
    let startDate;

    switch (type) {
      case 'today':
        startDate = today;
        break;
      case 'week':
        startDate = localDate(7);
        break;
      case 'month':
        startDate = localDate(30);
        break;
      default:
        return;
    }

    setLoading(true);
    try {
      const response = await reportService.getSalesReport(startDate, today, 'daily', restaurantId);
      setReportData(response);
      setSelectedReport('sales');
      setSalesFilters({ startDate, endDate: today, groupBy: 'daily' });
    } catch (error) {
      console.error('Error al generar reporte rápido:', error);
      avisar('Error al generar el reporte');
    } finally {
      setLoading(false);
    }
  };

  const generateTopProducts = async () => {
    const today = localDate();
    const startDate = localDate(30);

    setLoading(true);
    try {
      const response = await reportService.getTopProductsReport(startDate, today, 10, null, restaurantId);
      setReportData(response);
      setSelectedReport('products');
      setProductsFilters({ startDate, endDate: today, limit: 10, categoryId: '' });
    } catch (error) {
      console.error('Error al generar reporte de productos:', error);
      avisar('Error al generar el reporte');
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // GENERACIÓN PERSONALIZADA
  // ========================================
  const generateCustomReport = async () => {
    if (!selectedReport) {
      avisar('Elige un tipo de reporte');
      return;
    }

    setLoading(true);
    try {
      let response;
      switch (selectedReport) {
        case 'sales':
          response = await reportService.getSalesReport(
            salesFilters.startDate,
            salesFilters.endDate,
            salesFilters.groupBy,
            restaurantId
          );
          break;
        case 'products':
          response = await reportService.getTopProductsReport(
            productsFilters.startDate,
            productsFilters.endDate,
            productsFilters.limit,
            productsFilters.categoryId || null,
            restaurantId
          );
          break;
        case 'customers':
          response = await reportService.getCustomersReport(
            customersFilters.startDate,
            customersFilters.endDate,
            customersFilters.type,
            restaurantId
          );
          break;
        case 'financial':
          response = await reportService.getFinancialReport(
            financialFilters.month,
            financialFilters.year,
            restaurantId
          );
          break;
        case 'status':
          response = await reportService.getOrdersByStatusReport(
            statusFilters.startDate,
            statusFilters.endDate,
            restaurantId
          );
          break;
        case 'restaurants':
          response = await reportService.getRestaurantsReport(statusFilters.startDate, statusFilters.endDate, restaurantId);
          break;
        default:
          avisar('Tipo de reporte no válido');
          return;
      }
      setReportData(response);
    } catch (error) {
      console.error('Error al generar reporte:', error);
      avisar(error.error || 'Error al generar el reporte');
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // EXPORTACIÓN
  // ========================================
  const handleExportPDF = () => {
    if (!reportData) {
      avisar('Primero genera un reporte');
      return;
    }

    try {
      switch (selectedReport) {
        case 'sales':
          generateSalesReportPDF(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'products':
          generateProductsReportPDF(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'customers':
          generateCustomersReportPDF(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'financial':
          generateFinancialReportPDF(reportData.data, reportData.filters);
          break;
        case 'status':
          generateOrdersByStatusReportPDF(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'restaurants':
          generateRestaurantsReportPDF(reportData.data, reportData.totals, reportData.filters);
          break;
        default:
          avisar('Tipo de reporte no válido');
      }
    } catch (error) {
      console.error('Error al generar PDF:', error);
      avisar('Error al generar el PDF');
    }
  };

  const handleExportExcel = async () => {
    if (!reportData) {
      avisar('Primero genera un reporte');
      return;
    }

    try {
      switch (selectedReport) {
        case 'sales':
          await generateSalesReportExcel(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'products':
          await generateProductsReportExcel(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'customers':
          await generateCustomersReportExcel(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'financial':
          await generateFinancialReportExcel(reportData.data, reportData.filters);
          break;
        case 'status':
          await generateOrdersByStatusExcel(reportData.data, reportData.totals, reportData.filters);
          break;
        case 'restaurants':
          await generateRestaurantsReportExcel(reportData.data, reportData.totals, reportData.filters);
          break;
        default:
          avisar('Exportación a Excel no disponible para este tipo de reporte');
      }
    } catch (error) {
      console.error('Error al generar Excel:', error);
      avisar('Error al generar el archivo Excel');
    }
  };

  const handleExportCSV = () => {
    if (!reportData || !reportData.data) {
      avisar('Primero genera un reporte');
      return;
    }

    try {
      const fileName = `reporte-${selectedReport}-${localDate()}`;
      // El financiero no es una lista: cada método de pago es una fila y el total va al final
      const rows = selectedReport === 'financial'
        ? [
            ...Object.entries(reportData.data.paymentMethods).map(([method, info]) => ({
              concepto: METODOS[method] || method, pedidos: info.count, ingresos: info.revenue
            })),
            { concepto: 'Total bruto', pedidos: reportData.data.totalOrders, ingresos: reportData.data.grossRevenue },
            { concepto: 'IVA', ingresos: reportData.data.taxCollected },
            { concepto: 'Total neto', ingresos: reportData.data.netRevenue }
          ]
        : reportData.data;
      exportToCSV(rows, fileName);
    } catch (error) {
      console.error('Error al generar CSV:', error);
      avisar('Error al generar el archivo CSV');
    }
  };

  // ========================================
  // FILTROS DE CADA REPORTE
  // ========================================
  const fecha = (filtros, setFiltros, nombre, etiqueta) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`f-${nombre}`}>{etiqueta}</label>
      <input id={`f-${nombre}`} type="date" className="form-input" value={filtros[nombre]} onChange={(e) => setFiltros({ ...filtros, [nombre]: e.target.value })} />
    </div>
  );
  const lista = (filtros, setFiltros, nombre, etiqueta, opciones) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`f-${nombre}`}>{etiqueta}</label>
      <select id={`f-${nombre}`} className="form-input" value={filtros[nombre]} onChange={(e) => setFiltros({ ...filtros, [nombre]: e.target.value })}>
        {opciones.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
      </select>
    </div>
  );
  const entreFechas = (filtros, setFiltros) => <>{fecha(filtros, setFiltros, 'startDate', 'Desde')}{fecha(filtros, setFiltros, 'endDate', 'Hasta')}</>;

  const renderFilters = () => {
    switch (selectedReport) {
      case 'sales':
        return <>{entreFechas(salesFilters, setSalesFilters)}{lista(salesFilters, setSalesFilters, 'groupBy', 'Agrupar por', [['daily', 'Día'], ['weekly', 'Semana'], ['monthly', 'Mes'], ['yearly', 'Año']])}</>;
      case 'products':
        return (
          <>
            {entreFechas(productsFilters, setProductsFilters)}
            {lista(productsFilters, setProductsFilters, 'limit', 'Cuántos', [5, 10, 20, 50].map((n) => [n, `Los ${n} primeros`]))}
            {lista(productsFilters, setProductsFilters, 'categoryId', 'Categoría', [['', 'Todas'], ...categories.map((c) => [c.id, c.name])])}
          </>
        );
      case 'customers':
        return <>{entreFechas(customersFilters, setCustomersFilters)}{lista(customersFilters, setCustomersFilters, 'type', 'Clientes', [['all', 'Todos'], ['frequent', 'Frecuentes (3 pedidos o más)'], ['new', 'Nuevos'], ['inactive', 'Inactivos']])}</>;
      case 'financial':
        return (
          <>
            {lista(financialFilters, setFinancialFilters, 'month', 'Mes', Array.from({ length: 12 }, (_, i) => [i + 1, new Date(2024, i, 1).toLocaleDateString('es-ES', { month: 'long' })]))}
            {lista(financialFilters, setFinancialFilters, 'year', 'Año', Array.from({ length: 5 }, (_, i) => [new Date().getFullYear() - i, new Date().getFullYear() - i]))}
          </>
        );
      case 'restaurants':
      case 'status':
        return entreFechas(statusFilters, setStatusFilters);
      default:
        return null;
    }
  };

  // ========================================
  // VISTA PREVIA
  // ========================================
  const renderPreview = () => {
    if (!reportData) return <Vacio icono="grafico" titulo="Aquí verás el reporte" texto="Elige uno de los rápidos o arma el tuyo con los filtros. Luego puedes descargarlo." />;
    const { data, totals } = reportData;
    if (selectedReport !== 'financial' && data.length === 0) return <Vacio icono="grafico" titulo="No hay datos en esas fechas" texto="Prueba con un período más largo o con otro restaurante." />;

    switch (selectedReport) {
      case 'sales':
        return (
          <>
            <Cifras datos={[['Ingresos', dinero(totals.totalRevenue)], ['Pedidos', totals.totalOrders], ['Promedio por pedido', dinero(totals.averageOrderValue)], ['Entregados', totals.deliveredOrders]]} />
            {data.length > 1 && (
              <figure className="grafico">
                <figcaption>Ingresos por período</figcaption>
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={data.map((fila) => ({ ...fila, total_revenue: Number(fila.total_revenue) })).reverse()} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="#ece5e8" vertical={false} />
                    <XAxis dataKey="period" tick={{ fill: '#6b5961', fontSize: 13 }} tickLine={false} axisLine={{ stroke: '#cbbcc3' }} minTickGap={24} />
                    <YAxis tick={{ fill: '#6b5961', fontSize: 13 }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} width={56} />
                    <Tooltip content={<Punto />} cursor={{ stroke: '#cbbcc3' }} />
                    <Line type="linear" dataKey="total_revenue" stroke="#8e2450" strokeWidth={2} dot={data.length <= 14 ? { r: 4, fill: '#8e2450', stroke: '#fff', strokeWidth: 2 } : false} activeDot={{ r: 6 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </figure>
            )}
            <Tabla filas={data} columnas={[['Período', (f) => f.period], ['Pedidos', (f) => f.total_orders, true], ['Ingresos', (f) => dinero(f.total_revenue), true], ['Promedio', (f) => dinero(f.average_order_value), true], ['Entregados', (f) => f.delivered_orders, true], ['Cancelados', (f) => f.cancelled_orders, true]]} />
          </>
        );
      case 'products':
        return (
          <>
            <Cifras datos={[['Unidades vendidas', totals.totalQuantitySold], ['Ingresos', dinero(totals.totalRevenue)], ['Productos', totals.totalProducts]]} />
            <Barras titulo="Unidades vendidas" filas={data.slice(0, 10).map((f) => [f.name, Number(f.total_quantity), f.total_quantity])} />
            <Tabla filas={data} columnas={[['Producto', (f) => f.name], ['Categoría', (f) => f.category], ['Cantidad', (f) => f.total_quantity, true], ['Ingresos', (f) => dinero(f.total_revenue), true], ['De los ingresos', (f) => `${f.revenue_percentage} %`, true]]} />
          </>
        );
      case 'customers':
        return (
          <>
            <Cifras datos={[['Clientes', totals.totalCustomers], ['Pedidos', totals.totalOrders], ['Ingresos', dinero(totals.totalRevenue)]]} />
            <Tabla filas={data} columnas={[['Cliente', (f) => f.name], ['Correo', (f) => f.email], ['Pedidos', (f) => f.total_orders || 0, true], ['Ha gastado', (f) => dinero(f.total_spent), true], ['Promedio', (f) => dinero(f.average_order), true], ['Último pedido', (f) => fechaCorta(f.last_order) || 'Nunca']]} />
          </>
        );
      case 'financial':
        return (
          <>
            <Cifras datos={[['Ingresos brutos', dinero(data.grossRevenue)], ['Ingresos netos', dinero(data.netRevenue)], ['IVA recaudado', dinero(data.taxCollected)], ['Envíos recaudados', dinero(data.shippingRevenue)], ['Pedidos', data.totalOrders]]} />
            {Object.keys(data.paymentMethods || {}).length > 0 && <Barras titulo="Ingresos por forma de pago" filas={Object.entries(data.paymentMethods).map(([metodo, info]) => [METODOS[metodo] || metodo, Number(info.revenue), dinero(info.revenue)])} />}
          </>
        );
      case 'status': {
        const nombre = (f) => STATUS_LABELS[f.status] || f.status;
        return (
          <>
            <Cifras datos={[['Pedidos', totals.totalOrders], ['Ingresos', dinero(totals.totalRevenue)], ['Entrega en promedio', `${totals.avgDeliveryHours} h`]]} />
            <Barras titulo="Pedidos en cada estado" filas={data.map((f) => [nombre(f), Number(f.count), f.count])} />
            <Tabla filas={data} columnas={[['Estado', nombre], ['Pedidos', (f) => f.count, true], ['Ingresos', (f) => dinero(f.revenue), true], ['Del total', (f) => `${f.percentage} %`, true]]} />
          </>
        );
      }
      case 'restaurants': {
        const monto = (titulo, columna) => [titulo, (f) => dinero(f[columna]), true];
        return (
          <>
            <Cifras datos={[['Total cobrado', dinero(totals.total)], ['Comisión', dinero(totals.commission)], ['Queda para la plataforma', dinero(totals.platform_net)]]} />
            <Tabla filas={data} total={totals} columnas={[
              ['Restaurante', (f) => f.name], ['Pedidos', (f) => f.orders, true], monto('Productos', 'sales'), monto('Descuentos', 'discounts'), monto('IVA', 'tax'), monto('Envíos', 'delivery_fees'), monto('Cobrado', 'total'),
              monto('Comisión', 'commission'), monto('Al restaurante', 'restaurant_payout'), monto('A repartidores', 'courier_earnings'), monto('Plataforma', 'platform_net')
            ]} />
            <p className="form-hint">Pedidos entregados. Los anteriores a la llegada de varios restaurantes no tienen comisión ni reparto guardado: cuentan en el total cobrado y en cero en lo demás.</p>
          </>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div className="panel-page">
      <header className="panel-cabeza">
        <div>
          <h1>Reportes</h1>
          <p>Míralos aquí o descárgalos en PDF, Excel o CSV</p>
        </div>
        <div className="panel-acciones" role="group" aria-label="Reportes rápidos">
          <button className="btn btn-outline btn-sm" onClick={() => generateQuickReport('today')} disabled={loading}>Ventas de hoy</button>
          <button className="btn btn-outline btn-sm" onClick={() => generateQuickReport('week')} disabled={loading}>De la semana</button>
          <button className="btn btn-outline btn-sm" onClick={() => generateQuickReport('month')} disabled={loading}>Del mes</button>
          <button className="btn btn-outline btn-sm" onClick={generateTopProducts} disabled={loading}>Los 10 más vendidos</button>
        </div>
      </header>

      <div className="filtros">
        <div className="form-group ancho">
          <label className="form-label" htmlFor="report-type">Tipo de reporte</label>
          <select id="report-type" className="form-input" value={selectedReport} disabled={loading}
            onChange={(e) => {
              setSelectedReport(e.target.value);
              setReportData(null); // los datos del reporte anterior no sirven para este
            }}>
            <option value="">Elige uno</option>
            {TIPOS.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        </div>
        <div className="form-group ancho">
          <label className="form-label" htmlFor="report-restaurant">Restaurante</label>
          <select id="report-restaurant" className="form-input" value={restaurantId} disabled={loading}
            onChange={(e) => {
              setRestaurantId(e.target.value);
              setProductsFilters({ ...productsFilters, categoryId: '' }); // las categorías son de cada restaurante
              setReportData(null);
            }}>
            <option value="">Todos</option>
            {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        {renderFilters()}
        <button className="btn btn-primary" onClick={generateCustomReport} disabled={loading || !selectedReport}>{loading ? 'Generando...' : 'Generar'}</button>
      </div>

      <section className="panel-card reporte" aria-live="polite">
        {reportData && !loading && (
          <div className="panel-titulo">
            <h2>{TIPOS.find(([t]) => t === selectedReport)?.[1]}</h2>
            <div className="panel-acciones">
              <button className="btn btn-outline btn-sm" onClick={handleExportPDF}><Icono nombre="descargar" /> PDF</button>
              <button className="btn btn-outline btn-sm" onClick={handleExportExcel}><Icono nombre="descargar" /> Excel</button>
              <button className="btn btn-outline btn-sm" onClick={handleExportCSV}><Icono nombre="descargar" /> CSV</button>
            </div>
          </div>
        )}
        {loading ? <Cargando texto="Generando el reporte..." /> : renderPreview()}
      </section>
    </div>
  );
};

export default Reportes;
