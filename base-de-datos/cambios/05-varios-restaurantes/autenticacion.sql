-- Sesión 5: la cuenta de un restaurante. Cada una lleva un solo restaurante, y cada restaurante, una sola cuenta.

ALTER TABLE users
  ADD COLUMN restaurant_id uuid UNIQUE,
  ADD CONSTRAINT users_role_check CHECK (role IN ('customer', 'restaurant', 'delivery', 'admin')),
  ADD CONSTRAINT users_restaurante_check CHECK ((role = 'restaurant') = (restaurant_id IS NOT NULL));
COMMENT ON COLUMN users.restaurant_id IS 'Restaurante de ms2-menu que lleva esta cuenta. Los demás servicios lo preguntan aquí: nunca lo aceptan del navegador';
