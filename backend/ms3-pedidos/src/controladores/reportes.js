const pool = require('../configuracion/base-de-datos');
const { pedir, responderFallo } = require('../servicios/interno');
const { revisarRango } = require('../servicios/fechas');
const { SUMAS_PLATAFORMA } = require('../servicios/dinero');

// Los mismos estados que cuentan como ingreso en el panel principal
const CON_INGRESO = "status NOT IN ('pending', 'cancelled')";
// req.alcance: el restaurante elegido, o null para todos
const deRestaurante = (n, columna = 'restaurant_id') => `($${n}::uuid IS NULL OR ${columna} = $${n})`;
// El día final entra completo
const enRango = (columna) => `${columna} >= $1::date AND ${columna} < $2::date + 1`;

// Fechas de la petición, o null si ya se respondió con el error
const leerRango = (req, res) => {
  try {
    return revisarRango(req.query);
  } catch (error) {
    res.status(error.codigo).json({ error: error.message });
    return null;
  }
};

// ============================================
// REPORTE DE VENTAS
// ============================================
const getSalesReport = async (req, res) => {
  try {
    const rango = leerRango(req, res);
    if (!rango) return;
    const { startDate, endDate } = rango;
    const { groupBy = 'daily' } = req.query;

    // Formato de fecha según agrupación
    const dateFormats = {
      daily: 'YYYY-MM-DD',
      weekly: 'IYYY-IW',
      monthly: 'YYYY-MM',
      yearly: 'YYYY'
    };

    const dateFormat = dateFormats[groupBy] || dateFormats.daily;

    const result = await pool.query(
      `SELECT
        TO_CHAR(created_at, $3) as period,
        COUNT(*) as total_orders,
        COALESCE(SUM(total) FILTER (WHERE ${CON_INGRESO}), 0) as total_revenue,
        COALESCE(AVG(total) FILTER (WHERE ${CON_INGRESO}), 0) as average_order_value,
        COUNT(*) FILTER (WHERE ${CON_INGRESO}) as paid_orders,
        COUNT(CASE WHEN status = 'delivered' THEN 1 END) as delivered_orders,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders
      FROM orders
      WHERE ${enRango('created_at')} AND ${deRestaurante(4)}
      GROUP BY TO_CHAR(created_at, $3)
      ORDER BY period DESC`,
      [startDate, endDate, dateFormat, req.alcance]
    );

    // Calcular totales generales
    let conIngreso = 0;
    const totals = {
      totalOrders: 0,
      totalRevenue: 0,
      deliveredOrders: 0,
      cancelledOrders: 0
    };

    result.rows.forEach(row => {
      conIngreso += parseInt(row.paid_orders);
      totals.totalOrders += parseInt(row.total_orders);
      totals.totalRevenue += parseFloat(row.total_revenue);
      totals.deliveredOrders += parseInt(row.delivered_orders);
      totals.cancelledOrders += parseInt(row.cancelled_orders);
    });

    totals.averageOrderValue = conIngreso > 0 ? totals.totalRevenue / conIngreso : 0;

    res.json({
      success: true,
      data: result.rows,
      totals,
      filters: { startDate, endDate, groupBy }
    });

  } catch (error) {
    responderFallo(res, error, 'Error al generar reporte de ventas');
  }
};

// ============================================
// REPORTE DE PRODUCTOS MÁS VENDIDOS
// ============================================
const getTopProductsReport = async (req, res) => {
  try {
    const rango = leerRango(req, res);
    if (!rango) return;
    const { startDate, endDate } = rango;
    const { limit = 10, categoryId } = req.query;

    if (!(Number(limit) >= 1 && Number(limit) <= 100)) {
      return res.status(400).json({ error: 'El límite debe estar entre 1 y 100' });
    }

    // La categoría la conoce el menú; las ventas, esta base
    const deCategoria = categoryId ? (await pedir('menu', `/categorias/${encodeURIComponent(categoryId)}/productos`)).ids : null;
    const vendidos = await pool.query(
      `SELECT
        oi.product_id,
        (ARRAY_AGG(oi.product_name ORDER BY o.created_at DESC))[1] as product_name,
        COALESCE(SUM(oi.quantity), 0) as total_quantity,
        COALESCE(SUM(oi.subtotal), 0) as total_revenue,
        COUNT(DISTINCT oi.order_id) as order_count
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE o.status = 'delivered'
        AND ${enRango('o.created_at')}
        AND ($3::uuid[] IS NULL OR oi.product_id = ANY($3::uuid[]))
        AND ${deRestaurante(5, 'o.restaurant_id')}
      GROUP BY oi.product_id, CASE WHEN oi.product_id IS NULL THEN oi.product_name END
      ORDER BY total_quantity DESC, total_revenue DESC, product_name
      LIMIT $4`,
      [startDate, endDate, deCategoria, parseInt(limit), req.alcance]
    );

    // Un producto que ya se borró del menú sale con el nombre que tenía al venderse
    const { productos } = await pedir('menu', '/productos/consulta', {
      metodo: 'POST', cuerpo: { productos: vendidos.rows.map((v) => v.product_id).filter(Boolean) }
    });
    const enMenu = new Map(productos.map((p) => [p.id, p]));
    const result = {
      rows: vendidos.rows.map(({ product_id, product_name, ...ventas }) => {
        const p = enMenu.get(product_id);
        return { id: p?.id ?? null, name: p?.name ?? product_name, category: p?.category_name ?? 'Sin categoría', price: p?.price ?? null, ...ventas };
      })
    };

    // Calcular porcentajes
    const totalRevenue = result.rows.reduce((sum, row) => sum + parseFloat(row.total_revenue), 0);
    const totalQuantity = result.rows.reduce((sum, row) => sum + parseInt(row.total_quantity), 0);

    const dataWithPercentages = result.rows.map(row => ({
      ...row,
      revenue_percentage: totalRevenue > 0 ? ((parseFloat(row.total_revenue) / totalRevenue) * 100).toFixed(2) : 0,
      quantity_percentage: totalQuantity > 0 ? ((parseInt(row.total_quantity) / totalQuantity) * 100).toFixed(2) : 0
    }));

    res.json({
      success: true,
      data: dataWithPercentages,
      totals: {
        totalProducts: result.rows.length,
        totalQuantitySold: totalQuantity,
        totalRevenue: totalRevenue
      },
      filters: { startDate, endDate, limit, categoryId }
    });

  } catch (error) {
    responderFallo(res, error, 'Error al generar reporte de productos');
  }
};

// ============================================
// REPORTE POR RESTAURANTE
// ============================================
// Lo entregado y cómo se repartió. La fila de totales se suma en la base, no a partir de las demás.
const getRestaurantsReport = async (req, res) => {
  try {
    const rango = leerRango(req, res);
    if (!rango) return;
    const donde = `FROM orders WHERE status = 'delivered' AND ${enRango('created_at')} AND ${deRestaurante(3)}`;
    const valores = [rango.startDate, rango.endDate, req.alcance];
    const [filas, { rows: [totals] }, { restaurantes }] = await Promise.all([
      pool.query(`SELECT restaurant_id AS id, ${SUMAS_PLATAFORMA} ${donde} GROUP BY restaurant_id ORDER BY total DESC`, valores),
      pool.query(`SELECT ${SUMAS_PLATAFORMA} ${donde}`, valores),
      pedir('menu', '/restaurantes')
    ]);
    const nombres = new Map(restaurantes.map((r) => [r.id, r.name]));
    res.json({ success: true, data: filas.rows.map((f) => ({ ...f, name: nombres.get(f.id) ?? 'Restaurante eliminado' })), totals, filters: rango });
  } catch (error) {
    responderFallo(res, error, 'Error al generar reporte por restaurante');
  }
};

// ============================================
// REPORTE DE CLIENTES
// ============================================
const getCustomersReport = async (req, res) => {
  try {
    const rango = leerRango(req, res);
    if (!rango) return;
    const { startDate, endDate } = rango;
    const { type = 'all' } = req.query;

    // ms1-autenticacion sabe quiénes son los clientes; esta base, lo que compraron
    const [{ clientes }, compras] = await Promise.all([
      pedir('auth', type === 'new' ? `/clientes?desde=${startDate}&hasta=${endDate}` : '/clientes'),
      pool.query(
        `SELECT user_id, COUNT(*) as total_orders, SUM(total) as total_spent, AVG(total) as average_order, MAX(created_at) as last_order
         FROM orders
         WHERE status = 'delivered' AND user_id IS NOT NULL AND ${enRango('created_at')} AND ${deRestaurante(3)}
         GROUP BY user_id`, [startDate, endDate, req.alcance])
    ]);
    const porCliente = new Map(compras.rows.map(({ user_id, ...totales }) => [user_id, totales]));
    const SIN_COMPRAS = { total_orders: '0', total_spent: '0', average_order: '0', last_order: null };
    const FILTROS = { frequent: (c) => c.total_orders >= 3, inactive: (c) => Number(c.total_orders) === 0 };
    const result = {
      rows: clientes.map((c) => ({ ...c, ...(porCliente.get(c.id) || SIN_COMPRAS) }))
        .filter(FILTROS[type] || (() => true))
        .sort((a, b) => b.total_spent - a.total_spent)
    };

    // Calcular totales
    const totals = {
      totalCustomers: result.rows.length,
      totalRevenue: result.rows.reduce((sum, row) => sum + (parseFloat(row.total_spent) || 0), 0),
      totalOrders: result.rows.reduce((sum, row) => sum + parseInt(row.total_orders || 0), 0)
    };

    res.json({
      success: true,
      data: result.rows,
      totals,
      filters: { startDate, endDate, type }
    });

  } catch (error) {
    responderFallo(res, error, 'Error al generar reporte de clientes');
  }
};

// ============================================
// REPORTE FINANCIERO
// ============================================
const getFinancialReport = async (req, res) => {
  try {
    const month = Number(req.query.month);
    const year = Number(req.query.year);
    if (!(Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 2000 && year <= 2100)) {
      return res.status(400).json({ error: 'El mes o el año no son válidos' });
    }

    const mes = `${year}-${String(month).padStart(2, '0')}`;
    const startDate = `${mes}-01`;
    const endDate = `${mes}-${new Date(year, month, 0).getDate()}`;

    // Obtener datos financieros
    const query = `
      SELECT
        COUNT(*) as total_orders,
        COALESCE(SUM(total), 0) as gross_revenue,
        COALESCE(SUM(delivery_fee), 0) as shipping_revenue,
        COALESCE(SUM(tax), 0) as tax_collected,
        payment_method,
        COUNT(*) as payment_count
      FROM orders
      WHERE status = 'delivered'
        AND ${enRango('created_at')} AND ${deRestaurante(3)}
      GROUP BY payment_method
    `;

    const result = await pool.query(query, [startDate, endDate, req.alcance]);

    // Calcular totales generales
    let grossRevenue = 0;
    let shippingRevenue = 0;
    let taxCollected = 0;
    let totalOrders = 0;
    const paymentMethods = {};

    result.rows.forEach(row => {
      grossRevenue += parseFloat(row.gross_revenue) || 0;
      shippingRevenue += parseFloat(row.shipping_revenue) || 0;
      taxCollected += parseFloat(row.tax_collected) || 0;
      totalOrders += parseInt(row.total_orders) || 0;

      paymentMethods[row.payment_method] = {
        count: parseInt(row.payment_count),
        revenue: parseFloat(row.gross_revenue)
      };
    });

    // El IVA se cobra al cliente pero no es ingreso del negocio
    const netRevenue = Math.round((grossRevenue - taxCollected) * 100) / 100;

    res.json({
      success: true,
      data: {
        grossRevenue,
        shippingRevenue,
        taxCollected,
        netRevenue,
        totalOrders,
        paymentMethods
      },
      filters: { month, year }
    });

  } catch (error) {
    responderFallo(res, error, 'Error al generar reporte financiero');
  }
};

// ============================================
// REPORTE DE PEDIDOS POR ESTADO
// ============================================
const getOrdersByStatusReport = async (req, res) => {
  try {
    const rango = leerRango(req, res);
    if (!rango) return;
    const { startDate, endDate } = rango;

    // Obtener conteo por estado
    const countQuery = `
      SELECT
        status,
        COUNT(*) as count,
        COALESCE(SUM(total) FILTER (WHERE ${CON_INGRESO}), 0) as revenue
      FROM orders
      WHERE ${enRango('created_at')} AND ${deRestaurante(3)}
      GROUP BY status
      ORDER BY count DESC
    `;

    const countResult = await pool.query(countQuery, [startDate, endDate, req.alcance]);

    // Calcular tiempo promedio de entrega
    const avgTimeQuery = `
      SELECT
        COALESCE(AVG(EXTRACT(EPOCH FROM (delivered_at - created_at))/3600), 0) as avg_delivery_hours
      FROM orders
      WHERE status = 'delivered'
        AND ${enRango('created_at')} AND ${deRestaurante(3)}
    `;

    const avgTimeResult = await pool.query(avgTimeQuery, [startDate, endDate, req.alcance]);

    // Calcular totales
    const totalOrders = countResult.rows.reduce((sum, row) => sum + parseInt(row.count), 0);
    const totalRevenue = countResult.rows.reduce((sum, row) => sum + (parseFloat(row.revenue) || 0), 0);

    // Calcular porcentajes
    const dataWithPercentages = countResult.rows.map(row => ({
      status: row.status,
      count: parseInt(row.count),
      revenue: parseFloat(row.revenue) || 0,
      percentage: totalOrders > 0 ? ((parseInt(row.count) / totalOrders) * 100).toFixed(2) : 0
    }));

    res.json({
      success: true,
      data: dataWithPercentages,
      totals: {
        totalOrders,
        totalRevenue,
        avgDeliveryHours: parseFloat(avgTimeResult.rows[0]?.avg_delivery_hours || 0).toFixed(2)
      },
      filters: { startDate, endDate }
    });

  } catch (error) {
    responderFallo(res, error, 'Error al generar reporte de pedidos por estado');
  }
};

// ============================================
// OBTENER CATEGORÍAS (para filtros)
// ============================================
const getCategories = async (req, res) => {
  try {
    const { categorias } = await pedir('menu', req.alcance ? `/categorias?restaurante=${req.alcance}` : '/categorias');
    res.json({ success: true, categories: categorias });
  } catch (error) {
    responderFallo(res, error, 'Error al obtener categorías');
  }
};

module.exports = {
  getSalesReport,
  getTopProductsReport,
  getRestaurantsReport,
  getCustomersReport,
  getFinancialReport,
  getOrdersByStatusReport,
  getCategories
};
