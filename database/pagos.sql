-- Base deliveo_pagos (payment-service): cobros y tarjetas guardadas.
-- order_id y restaurant_id son de order-service y menu-service; user_id, de auth-service.

CREATE FUNCTION update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid,
  user_id uuid,
  restaurant_id uuid NOT NULL,
  amount numeric(10,2) NOT NULL,
  status varchar(50) DEFAULT 'pending',
  payment_method varchar(50) NOT NULL,
  transaction_id varchar(255) UNIQUE,
  payment_data jsonb,
  error_message text,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_payments_order_id ON payments (order_id);
CREATE INDEX idx_payments_status ON payments (status);
CREATE INDEX idx_payments_user_id ON payments (user_id);
-- Un pedido no se puede cobrar dos veces, aunque lleguen dos peticiones a la vez
CREATE UNIQUE INDEX payments_un_cobro_por_pedido ON payments (order_id) WHERE status = 'completed';
CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE saved_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  card_type varchar(50) NOT NULL,
  last_four_digits varchar(4) NOT NULL,
  cardholder_name varchar(255) NOT NULL,
  expiry_month integer NOT NULL CHECK (expiry_month BETWEEN 1 AND 12),
  -- El vencimiento lo comprueba el servicio: una regla con la fecha de hoy bloquearía las tarjetas al vencer
  expiry_year integer NOT NULL CHECK (expiry_year BETWEEN 2000 AND 2100),
  is_default boolean DEFAULT false,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE saved_cards IS 'Tarjetas guardadas (simuladas): solo los cuatro últimos números, nunca el CVV';
CREATE INDEX idx_saved_cards_user_id ON saved_cards (user_id);

-- Avisos a order-service. Se guardan en la misma transacción que el cobro
-- y se reintentan hasta que order-service los recibe.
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
