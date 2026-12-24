const pool = require('../config/database');
const { cambiarEstado, CambioInvalido, SQL_TARJETA_PAGADA } = require('../servicios/estados');

// ============================================
// SCHEDULER PARA CAMBIOS AUTOMÁTICOS DE ESTADO
// ============================================

// Entre la consulta y el cambio, alguien puede haber movido el pedido: se vuelve a comprobar ya bloqueado.
const cambiarSiSigue = async (id, previo, nuevo, notas) => {
  try {
    await cambiarEstado(id, nuevo, {
      revisar: (o) => { if (o.status !== previo) throw new CambioInvalido(409, 'El pedido cambió'); },
      notas
    });
    console.log(`Pedido ${id}: ${previo} -> ${nuevo} (automático)`);
  } catch (error) {
    if (!(error instanceof CambioInvalido)) console.error(`Error al pasar el pedido ${id} a ${nuevo}:`, error.message);
  }
};

/**
 * Confirma los pedidos que llevan 2 minutos en 'pending', solo si son en efectivo o ya están pagados.
 * Una tarjeta rechazada o una transferencia sin revisar se quedan esperando.
 */
const autoConfirmOrders = async () => {
  try {
    const { rows } = await pool.query(
      `SELECT id FROM orders
       WHERE status = 'pending' AND created_at < NOW() - INTERVAL '2 minutes'
         AND (payment_method IS NULL OR payment_method = 'cash' OR payment_status = 'completed' OR ${SQL_TARJETA_PAGADA})`
    );
    for (const { id } of rows) await cambiarSiSigue(id, 'pending', 'confirmed', 'Confirmación automática después de 2 minutos');
  } catch (error) {
    console.error('❌ Error en auto-confirmación:', error.message);
  }
};

/**
 * Cambia órdenes de 'preparing' a 'ready' después del preparation_time
 * Usa el tiempo de preparación MÁS LARGO de los productos en la orden
 * El cambio a 'delivering' debe ser manual por el repartidor
 */
const autoMarkAsReady = async () => {
  try {
    const { rows } = await pool.query(
      `SELECT o.id, MAX(COALESCE(p.preparation_time, 0)) AS minutos
       FROM orders o
       JOIN order_items oi ON o.id = oi.order_id
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE o.status = 'preparing'
       GROUP BY o.id
       HAVING COALESCE(o.preparing_at, o.updated_at) < NOW() - MAKE_INTERVAL(mins => MAX(COALESCE(p.preparation_time, 0)))`
    );
    for (const { id, minutos } of rows) {
      await cambiarSiSigue(id, 'preparing', 'ready', `Pedido listo para entregar después de ${minutos} minutos de preparación`);
    }
  } catch (error) {
    console.error('❌ Error en auto-ready:', error.message);
  }
};

/**
 * Inicia los schedulers
 */
const startSchedulers = () => {
  console.log('🔄 Iniciando schedulers de órdenes...');

  // Auto-confirmar órdenes cada 1 minuto
  setInterval(autoConfirmOrders, 60 * 1000); // 1 minuto

  // Auto-marcar como 'ready' cada 1 minuto (después del tiempo de preparación)
  setInterval(autoMarkAsReady, 60 * 1000); // 1 minuto

  // Ejecutar inmediatamente al inicio
  autoConfirmOrders();
  autoMarkAsReady();

  console.log('✅ Schedulers iniciados:');
  console.log('   - Auto-confirmación (pending → confirmed): cada 1 minuto');
  console.log('   - Auto-listo (preparing → ready): cada 1 minuto');
};

module.exports = {
  startSchedulers,
  autoConfirmOrders,
  autoMarkAsReady
};
