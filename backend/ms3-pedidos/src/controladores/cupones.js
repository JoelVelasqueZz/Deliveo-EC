const pool = require('../configuracion/base-de-datos');
const { calcularDescuento, CuponInvalido } = require('../servicios/reglas-cupon');
const { centavos } = require('../servicios/precios');
const { pedir } = require('../servicios/interno');

const couponController = {
  /**
   * Obtener todos los cupones activos
   * GET /api/orders/coupons
   */
  getAllCoupons: async (req, res) => {
    try {

      const result = await pool.query(
        `SELECT id, code, name, description, type, value,
                min_amount, max_discount, day_of_week, is_weekend_only,
                trigger_type, valid_from, valid_until, max_uses_per_user, active
         FROM coupons
         WHERE active = true AND user_id IS NULL
         ORDER BY created_at DESC`
      );

      res.json({
        success: true,
        coupons: result.rows
      });

    } catch (error) {
      console.error('❌ [Coupons] Error:', error.message);
      res.status(500).json({ error: 'Error al obtener cupones' });
    }
  },

  /**
   * Obtener cupones aplicables para el usuario actual
   * GET /api/orders/coupons/available
   */
  getAvailableCoupons: async (req, res) => {
    try {
      const userId = req.user.userId;

      // Verificar si es primera compra
      const ordersResult = await pool.query(
        'SELECT COUNT(*) as count FROM orders WHERE user_id = $1 AND status != $2',
        [userId, 'cancelled']
      );
      const isFirstPurchase = parseInt(ordersResult.rows[0].count) === 0;

      // Obtener día actual (0=Domingo, 6=Sábado)
      const today = new Date().getDay();
      const isWeekend = today === 0 || today === 6;

      // Query mejorado con usos restantes - DEVUELVE TODOS LOS CUPONES
      const query = `
        SELECT
          c.id, c.code, c.name, c.description, c.type, c.value, c.min_amount, c.max_discount, c.day_of_week, c.is_weekend_only, c.trigger_type,
          c.valid_until, c.restaurant_id, c.max_uses_per_user, (c.user_id IS NOT NULL) as is_personal,
          (SELECT COUNT(*) FROM coupon_usage cu WHERE cu.coupon_id = c.id AND cu.user_id = $1) as times_used,
          (c.max_uses_per_user - (SELECT COUNT(*) FROM coupon_usage cu WHERE cu.coupon_id = c.id AND cu.user_id = $1)) as uses_remaining
        FROM coupons c
        WHERE c.active = true
          AND (c.user_id IS NULL OR c.user_id = $1)
          AND (c.valid_from IS NULL OR c.valid_from <= NOW())
          AND (c.valid_until IS NULL OR c.valid_until >= NOW())
        ORDER BY c.created_at DESC
      `;

      const result = await pool.query(query, [userId]);

      // Agregar información de disponibilidad
      // El de primera compra deja de ofrecerse a quien ya compró, salvo como "ya usado"
      const restaurantes = new Map(await pedir('menu', '/restaurantes').then((r) => r.restaurantes.map((x) => [x.id, x]), () => []));
      const suspendido = (c) => restaurantes.get(c.restaurant_id)?.status === 'suspended';
      const ofrecidos = result.rows.filter(c => !suspendido(c)).filter(c => c.trigger_type !== 'first_purchase' || isFirstPurchase || Number(c.times_used) > 0);
      const couponsWithStatus = ofrecidos.map(coupon => {
        const timesUsed = parseInt(coupon.times_used) || 0;
        const usesRemaining = parseInt(coupon.uses_remaining) || 0;
        const isExhausted = usesRemaining <= 0;

        // Verificar si está disponible HOY
        let isAvailableToday = true;
        if (coupon.trigger_type === 'first_purchase' && !isFirstPurchase) {
          isAvailableToday = false;
        } else if (coupon.day_of_week !== null && coupon.day_of_week !== today) {
          isAvailableToday = false;
        } else if (coupon.is_weekend_only && !isWeekend) {
          isAvailableToday = false;
        }

        return {
          ...coupon,
          restaurant_name: restaurantes.get(coupon.restaurant_id)?.name ?? null,
          times_used: timesUsed,
          uses_remaining: usesRemaining,
          is_exhausted: isExhausted,
          is_available_today: isAvailableToday && !isExhausted
        };
      });

      res.json({
        success: true,
        coupons: couponsWithStatus,
        isFirstPurchase
      });

    } catch (error) {
      console.error('❌ [Coupons] Error:', error.message);
      res.status(500).json({ error: 'Error al obtener cupones disponibles' });
    }
  },

  /**
   * Validar y calcular descuento de un cupón
   * POST /api/orders/coupons/validate
   * Body: { code, subtotal, restaurant_id }
   */
  validateCoupon: async (req, res) => {
    try {
      const userId = req.user.userId;
      const { code, restaurant_id: restaurantId, fulfillment } = req.body;
      const subtotal = Number(req.body.subtotal);

      if (typeof code !== 'string' || !code || !Number.isFinite(subtotal) || subtotal <= 0) {
        return res.status(400).json({ error: 'Código y subtotal son requeridos' });
      }

      // Buscar cupón
      const couponResult = await pool.query(
        `SELECT * FROM coupons WHERE UPPER(code) = UPPER($1) AND active = true`,
        [code]
      );

      if (couponResult.rows.length === 0) {
        return res.status(404).json({ error: 'Cupón no válido' });
      }

      const coupon = couponResult.rows[0];
      // Solo es una vista previa: al crear el pedido se vuelve a calcular con los precios reales.
      const { descuento: discountAmount, envioGratis } = await calcularDescuento(pool, coupon, userId, subtotal, { restaurantId, retiro: fulfillment === 'pickup' });

      res.json({
        success: true,
        valid: true,
        coupon: {
          id: coupon.id,
          code: coupon.code,
          name: coupon.name,
          type: coupon.type,
          value: coupon.value
        },
        discountAmount,
        freeShipping: envioGratis,
        newTotal: centavos(subtotal - discountAmount)
      });

    } catch (error) {
      if (error instanceof CuponInvalido) {
        return res.status(400).json({ error: error.message });
      }
      console.error('❌ [Coupons] Error validando cupón:', error.message);
      res.status(500).json({ error: 'Error al validar cupón' });
    }
  },

  /**
   * Obtener historial de cupones usados por el usuario
   * GET /api/orders/coupons/history
   */
  getCouponHistory: async (req, res) => {
    try {
      const userId = req.user.userId;

      const result = await pool.query(
        `SELECT cu.*, c.code, c.name, c.type, c.value, o.total as order_total
         FROM coupon_usage cu
         JOIN coupons c ON cu.coupon_id = c.id
         LEFT JOIN orders o ON cu.order_id = o.id
         WHERE cu.user_id = $1
         ORDER BY cu.used_at DESC`,
        [userId]
      );

      res.json({
        success: true,
        history: result.rows
      });

    } catch (error) {
      console.error('❌ [Coupons] Error:', error.message);
      res.status(500).json({ error: 'Error al obtener historial' });
    }
  }
};

module.exports = couponController;
