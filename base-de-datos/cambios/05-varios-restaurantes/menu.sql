-- Sesión 5: la ficha de cada restaurante, sus horarios y los productos agotados.
-- Las fechas con hora son timestamptz: marcan un instante, no la hora de una computadora.

ALTER TABLE restaurants
  ADD COLUMN description text,
  ADD COLUMN cuisine varchar(50),
  ADD COLUMN image_url varchar(500),
  ADD COLUMN address varchar(255),
  ADD COLUMN city varchar(100),
  ADD COLUMN status varchar(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  ADD COLUMN commission_rate numeric(5,4) NOT NULL DEFAULT 0.20 CHECK (commission_rate BETWEEN 0 AND 0.5),
  ADD COLUMN tax_rate numeric(5,4) NOT NULL DEFAULT 0.15 CHECK (tax_rate BETWEEN 0 AND 0.5),
  ADD COLUMN delivery_fee numeric(10,2) NOT NULL DEFAULT 2.50 CHECK (delivery_fee BETWEEN 0 AND 50),
  ADD COLUMN min_order numeric(10,2) NOT NULL DEFAULT 0 CHECK (min_order BETWEEN 0 AND 500),
  ADD COLUMN prep_minutes integer NOT NULL DEFAULT 20 CHECK (prep_minutes BETWEEN 5 AND 180),
  ADD COLUMN paused_until timestamptz,
  ADD COLUMN pause_reason varchar(200),
  ADD COLUMN busy_until timestamptz,
  ADD COLUMN busy_minutes integer NOT NULL DEFAULT 0 CHECK (busy_minutes BETWEEN 0 AND 120);
COMMENT ON COLUMN restaurants.commission_rate IS 'La fija el administrador, igual que tax_rate, delivery_fee y status. El resto lo cambia el restaurante';
CREATE UNIQUE INDEX restaurants_nombre_unico ON restaurants (lower(name));

CREATE TABLE restaurant_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  opens time NOT NULL,
  closes time NOT NULL,
  UNIQUE (restaurant_id, day_of_week, opens)
);
COMMENT ON TABLE restaurant_hours IS '0 es domingo. Si closes es anterior a opens, cierra pasada la medianoche; si son iguales, abre 24 horas';

ALTER TABLE products ADD COLUMN sold_out_until timestamptz;
ALTER TABLE product_extras ADD COLUMN sold_out_until timestamptz;
COMMENT ON COLUMN products.sold_out_until IS 'Agotado por hoy: vuelve solo a esta hora. Agotado sin fecha es is_available = false';
