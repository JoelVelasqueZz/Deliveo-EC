-- Sesión 5: pedidos de varios restaurantes, con el reparto del dinero, la entrega con PIN y lo que viene después.
-- Los pedidos anteriores se quedan con las columnas nuevas vacías: se reconocen porque fulfillment es NULL.

CREATE OR REPLACE FUNCTION record_order_status_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    CASE NEW.status
      WHEN 'placed' THEN NEW.placed_at = CURRENT_TIMESTAMP;
      WHEN 'confirmed' THEN NEW.confirmed_at = CURRENT_TIMESTAMP;
      WHEN 'preparing' THEN NEW.preparing_at = CURRENT_TIMESTAMP;
      WHEN 'ready' THEN NEW.ready_at = CURRENT_TIMESTAMP;
      WHEN 'delivering' THEN NEW.delivering_at = CURRENT_TIMESTAMP;
      WHEN 'delivered' THEN NEW.delivered_at = CURRENT_TIMESTAMP;
      ELSE NULL;
    END CASE;
    INSERT INTO order_status_history (order_id, status, change_type, notes)
    VALUES (NEW.id, NEW.status, 'automatic', 'Estado cambiado automáticamente por el sistema');
  END IF;
  RETURN NEW;
END;
$$;

-- Efectivo que un repartidor entregó a la plataforma
CREATE TABLE courier_cash_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid NOT NULL,
  amount numeric(10,2) NOT NULL,
  orders_count integer NOT NULL CHECK (orders_count > 0),
  received_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_courier_cash_receipts_courier ON courier_cash_receipts (courier_id, created_at DESC);

-- Liquidación semanal de un restaurante. Una vez cerrada, sus importes no cambian.
CREATE TABLE settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  week_start date NOT NULL CHECK (EXTRACT(ISODOW FROM week_start) = 1),
  orders_count integer NOT NULL,
  sales numeric(12,2) NOT NULL,
  discounts numeric(12,2) NOT NULL,
  tax numeric(12,2) NOT NULL,
  commission numeric(12,2) NOT NULL,
  courier_cost numeric(12,2) NOT NULL,
  payout numeric(12,2) NOT NULL,
  cash_collected numeric(12,2) NOT NULL,
  amount numeric(12,2) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  paid_at timestamptz,
  paid_by uuid,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (restaurant_id, week_start),
  CHECK (payout = sales - discounts + tax - commission - courier_cost),
  CHECK (amount = payout - cash_collected)
);
COMMENT ON COLUMN settlements.discounts IS 'Solo los cupones que paga el restaurante';
COMMENT ON COLUMN settlements.courier_cost IS 'Envíos que pagó el restaurante con sus cupones de envío gratis';
COMMENT ON COLUMN settlements.amount IS 'Lo que la plataforma debe al restaurante. Negativo si el restaurante cobró en efectivo más de lo que le toca';

ALTER TABLE coupons ADD COLUMN user_id uuid;
COMMENT ON COLUMN coupons.user_id IS 'Si no es NULL, solo lo puede usar esa persona (compensación de un reclamo)';
CREATE INDEX idx_coupons_restaurant_id ON coupons (restaurant_id);
CREATE INDEX idx_coupons_user_id ON coupons (user_id) WHERE user_id IS NOT NULL;

ALTER TABLE orders
  DROP CONSTRAINT check_order_status,
  ADD CONSTRAINT check_order_status CHECK (status IN
    ('pending', 'scheduled', 'placed', 'confirmed', 'preparing', 'ready', 'delivering', 'delivered', 'cancelled')),
  ADD COLUMN restaurant_name varchar(255),
  ADD COLUMN fulfillment varchar(20) CHECK (fulfillment IN ('delivery', 'pickup')),
  ADD COLUMN delivery_option varchar(20) CHECK (delivery_option IN ('hand', 'door', 'outside')),
  ADD COLUMN delivery_instructions varchar(300),
  ADD COLUMN scheduled_for timestamptz,
  ADD COLUMN placed_at timestamptz,
  ADD COLUMN prep_minutes integer,
  ADD COLUMN estimated_ready_at timestamptz,
  ADD COLUMN cancelled_by varchar(20) CHECK (cancelled_by IN ('customer', 'restaurant', 'admin', 'system')),
  ADD COLUMN cancel_reason varchar(300),
  ADD COLUMN delivery_pin char(4),
  ADD COLUMN pin_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN tax_rate numeric(5,4),
  ADD COLUMN commission_rate numeric(5,4),
  ADD COLUMN coupon_funded_by varchar(20) CHECK (coupon_funded_by IN ('platform', 'restaurant')),
  ADD COLUMN tip_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (tip_amount >= 0),
  ADD COLUMN tip_after_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (tip_after_amount >= 0),
  ADD COLUMN commission_amount numeric(10,2),
  ADD COLUMN courier_fee numeric(10,2),
  ADD COLUMN restaurant_payout numeric(10,2),
  ADD COLUMN platform_net numeric(10,2),
  ADD COLUMN settlement_id uuid REFERENCES settlements(id),
  ADD COLUMN cash_receipt_id uuid REFERENCES courier_cash_receipts(id),
  -- Un pedido nuevo no se puede guardar si las cuentas no cuadran al centavo
  ADD CONSTRAINT orders_total_cuadra CHECK (fulfillment IS NULL
    OR COALESCE(total = subtotal - discount_amount + tax + delivery_fee + tip_amount, false)),
  ADD CONSTRAINT orders_reparto_cuadra CHECK (fulfillment IS NULL
    OR COALESCE(total = restaurant_payout + courier_fee + tip_amount + platform_net, false)),
  ADD CONSTRAINT orders_entrega_check CHECK (fulfillment IS NULL
    OR (fulfillment = 'delivery' AND delivery_option IS NOT NULL)
    OR (fulfillment = 'pickup' AND delivery_option IS NULL AND delivery_fee = 0 AND courier_fee = 0 AND tip_amount = 0 AND delivery_person_id IS NULL)),
  ADD CONSTRAINT orders_puerta_pagada CHECK (delivery_option IS DISTINCT FROM 'door' OR payment_method <> 'cash');
COMMENT ON COLUMN orders.fulfillment IS 'delivery o pickup. NULL: pedido anterior a la sesión 5, sin reparto del dinero ni PIN';
COMMENT ON COLUMN orders.restaurant_payout IS 'Lo que recibe el restaurante: productos + IVA - comisión - su propio cupón';
COMMENT ON COLUMN orders.courier_fee IS 'Lo que gana el repartidor por el envío, aunque el cliente no lo pague por un cupón de envío gratis';
COMMENT ON COLUMN orders.platform_net IS 'Comisión menos los cupones que paga la plataforma. Puede ser negativo';
COMMENT ON COLUMN orders.delivery_pin IS 'Solo lo ve el cliente. Nunca se envía al repartidor ni al restaurante';
CREATE INDEX idx_orders_scheduled ON orders (scheduled_for) WHERE status IN ('pending', 'scheduled');
CREATE INDEX idx_orders_sin_liquidar ON orders (delivered_at) WHERE status = 'delivered' AND settlement_id IS NULL;

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  user_id uuid,
  restaurant_id uuid NOT NULL,
  delivery_person_id uuid,
  restaurant_rating integer NOT NULL CHECK (restaurant_rating BETWEEN 1 AND 5),
  courier_rating integer CHECK (courier_rating BETWEEN 1 AND 5),
  comment varchar(500),
  reply varchar(500),
  replied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_reviews_restaurant_id ON reviews (restaurant_id, created_at DESC);
CREATE INDEX idx_reviews_delivery_person_id ON reviews (delivery_person_id) WHERE delivery_person_id IS NOT NULL;

CREATE TABLE review_products (
  review_id uuid NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  product_name varchar(255) NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (review_id, product_id)
);
CREATE INDEX idx_review_products_product_id ON review_products (product_id);

CREATE TABLE order_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  user_id uuid,
  restaurant_id uuid NOT NULL,
  type varchar(20) NOT NULL CHECK (type IN ('missing', 'wrong', 'quality', 'other')),
  description varchar(1000) NOT NULL,
  has_photo boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'rejected')),
  resolution varchar(500),
  coupon_id uuid REFERENCES coupons(id),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((status = 'approved') = (coupon_id IS NOT NULL))
);
CREATE INDEX idx_order_issues_status ON order_issues (status, created_at);

-- Lo que se envía por la conexión en vivo: qué pedido cambió y a quién le interesa, sin ningún dato personal.
CREATE TABLE order_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL,
  type varchar(50) NOT NULL,
  user_id uuid,
  restaurant_id uuid,
  courier_id uuid,
  for_couriers boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_order_events_created_at ON order_events (created_at);
COMMENT ON COLUMN order_events.for_couriers IS 'Cambió la lista de pedidos disponibles: interesa a todos los repartidores';

CREATE FUNCTION avisar_order_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('order_events', row_to_json(NEW)::text);
  RETURN NULL;
END;
$$;
CREATE TRIGGER trigger_order_events AFTER INSERT ON order_events FOR EACH ROW EXECUTE FUNCTION avisar_order_event();

-- Última posición de cada repartidor, para el mapa de las futuras apps
CREATE TABLE courier_locations (
  courier_id uuid PRIMARY KEY,
  latitude numeric(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_meters numeric(8,1) CHECK (accuracy_meters >= 0),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
