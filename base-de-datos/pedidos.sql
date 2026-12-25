-- Base deliveo_pedidos (ms3-pedidos): pedidos, direcciones, cupones y avisos.
-- user_id, delivery_person_id y changed_by son cuentas de ms1-autenticacion.
-- restaurant_id, product_id, extra_id y category_id son de ms2-menu.

CREATE FUNCTION update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

CREATE FUNCTION record_order_status_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    CASE NEW.status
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

CREATE TABLE addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  street varchar(255) NOT NULL,
  city varchar(100) NOT NULL,
  postal_code varchar(20),
  reference varchar(255),
  is_default boolean DEFAULT false,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_addresses_user_id ON addresses (user_id);

CREATE TABLE coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid,
  code varchar(50) NOT NULL UNIQUE,
  name varchar(100) NOT NULL,
  description text,
  type varchar(20) NOT NULL CHECK (type IN ('percentage', 'fixed', 'free_shipping')),
  value numeric(10,2) NOT NULL,
  min_amount numeric(10,2),
  max_discount numeric(10,2),
  category_id uuid,
  day_of_week integer CHECK (day_of_week BETWEEN 0 AND 6),
  is_weekend_only boolean DEFAULT false,
  trigger_type varchar(50),
  auto_apply boolean DEFAULT false,
  valid_from timestamp,
  valid_until timestamp,
  max_uses_per_user integer DEFAULT 1,
  max_uses_total integer,
  current_uses integer DEFAULT 0,
  active boolean DEFAULT true,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON COLUMN coupons.restaurant_id IS 'Restaurante que lo ofrece. NULL: de toda la plataforma';
CREATE INDEX idx_coupons_active ON coupons (active);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  restaurant_id uuid NOT NULL,
  request_id uuid,
  address_id uuid REFERENCES addresses(id) ON DELETE SET NULL,
  status varchar(50) DEFAULT 'pending'
    CONSTRAINT check_order_status CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'delivering', 'delivered', 'cancelled')),
  subtotal numeric(10,2) NOT NULL,
  delivery_fee numeric(10,2) DEFAULT 0,
  tax numeric(10,2) DEFAULT 0,
  discount numeric(10,2) DEFAULT 0,
  total numeric(10,2) NOT NULL,
  payment_method varchar(50),
  special_instructions text,
  estimated_delivery timestamp,
  delivered_at timestamp,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp DEFAULT CURRENT_TIMESTAMP,
  street varchar(255),
  city varchar(100),
  postal_code varchar(20),
  reference text,
  confirmed_at timestamp,
  preparing_at timestamp,
  ready_at timestamp,
  delivering_at timestamp,
  delivery_person_id uuid,
  accepted_at timestamp,
  picked_up_at timestamp,
  payment_status varchar(50) DEFAULT 'pending',
  payment_confirmed_at timestamp,
  coupon_id uuid REFERENCES coupons(id) ON DELETE SET NULL,
  discount_amount numeric(10,2) DEFAULT 0,
  UNIQUE (user_id, request_id)
);
COMMENT ON COLUMN orders.request_id IS 'Lo genera el checkout: repetir la petición devuelve el mismo pedido en vez de crear otro';
COMMENT ON COLUMN orders.payment_status IS 'Copia del resultado del cobro para no consultar a ms4-pagos. El detalle está en deliveo_pagos.payments';
CREATE INDEX idx_orders_coupon_id ON orders (coupon_id);
CREATE INDEX idx_orders_created_at ON orders (created_at DESC);
CREATE INDEX idx_orders_delivery_person ON orders (delivery_person_id);
CREATE INDEX idx_orders_restaurant_id ON orders (restaurant_id);
CREATE INDEX idx_orders_status ON orders (status);
CREATE TRIGGER trigger_order_status_change BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION record_order_status_change();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid,
  product_name varchar(255) NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(10,2) NOT NULL,
  subtotal numeric(10,2) NOT NULL,
  preparation_minutes integer,
  special_instructions text,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON COLUMN order_items.preparation_minutes IS 'Los del producto al hacer el pedido. Solo informativo: el tiempo lo indica el restaurante al aceptar';
CREATE INDEX idx_order_items_order_id ON order_items (order_id);

CREATE TABLE order_item_extras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid REFERENCES order_items(id) ON DELETE CASCADE,
  extra_id uuid,
  name varchar(100) NOT NULL,
  price numeric(10,2) NOT NULL,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_order_item_extras_item_id ON order_item_extras (order_item_id);

CREATE TABLE order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES orders(id) ON DELETE CASCADE,
  status varchar(50) NOT NULL,
  changed_by uuid,
  change_type varchar(50) DEFAULT 'manual',
  notes text,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_order_status_history_order_id ON order_status_history (order_id);

CREATE TABLE coupon_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES coupons(id),
  user_id uuid NOT NULL,
  order_id uuid REFERENCES orders(id),
  discount_amount numeric(10,2) NOT NULL,
  used_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_coupon_usage_coupon ON coupon_usage (coupon_id);
CREATE INDEX idx_coupon_usage_user ON coupon_usage (user_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  type varchar(50) NOT NULL,
  title varchar(255) NOT NULL,
  message text NOT NULL,
  is_read boolean DEFAULT false,
  related_order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  action_url varchar(500),
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_notifications_user_id ON notifications (user_id, created_at DESC);

CREATE VIEW order_statistics AS
  SELECT date(created_at) AS order_date,
         count(*) AS total_orders,
         sum(total) AS total_revenue,
         avg(total) AS average_order_value,
         count(*) FILTER (WHERE status = 'delivered') AS delivered_orders,
         count(*) FILTER (WHERE status = 'cancelled') AS cancelled_orders,
         count(*) FILTER (WHERE status = 'pending') AS pending_orders
  FROM orders
  GROUP BY date(created_at)
  ORDER BY date(created_at) DESC;

-- Avisos a ms4-pagos. Se guardan en la misma transacción que el cambio del pedido
-- y se reintentan hasta que ms4-pagos los recibe.
CREATE TABLE pending_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL,
  type varchar(50) NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  delivered_at timestamp
);
CREATE INDEX idx_pending_events_pendientes ON pending_events (order_id, id) WHERE delivered_at IS NULL;
