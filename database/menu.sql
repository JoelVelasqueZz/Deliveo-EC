-- Base deliveo_menu (menu-service): restaurantes, su menú y los favoritos.

CREATE FUNCTION update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

CREATE TABLE restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER update_restaurants_updated_at BEFORE UPDATE ON restaurants FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id),
  name varchar(100) NOT NULL,
  description text,
  image_url varchar(500),
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (id, restaurant_id) -- la usa la clave foránea de products
);
CREATE INDEX idx_categories_restaurant_id ON categories (restaurant_id);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id),
  category_id uuid,
  name varchar(255) NOT NULL,
  description text,
  price numeric(10,2) NOT NULL,
  image_url varchar(500),
  is_available boolean DEFAULT true,
  preparation_time integer DEFAULT 15,
  calories integer,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp DEFAULT CURRENT_TIMESTAMP,
  -- La categoría tiene que ser del mismo restaurante que el producto
  CONSTRAINT products_category_fkey FOREIGN KEY (category_id, restaurant_id)
    REFERENCES categories (id, restaurant_id) ON DELETE SET NULL (category_id)
);
CREATE INDEX idx_products_available ON products (is_available);
CREATE INDEX idx_products_category_id ON products (category_id);
CREATE INDEX idx_products_restaurant_id ON products (restaurant_id);
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE product_extras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES products(id) ON DELETE CASCADE,
  name varchar(100) NOT NULL,
  price numeric(10,2) DEFAULT 0,
  is_available boolean DEFAULT true,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_product_extras_product_id ON product_extras (product_id);

CREATE TABLE favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid, -- cuenta de auth-service
  product_id uuid REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, product_id)
);
CREATE INDEX idx_favorites_product_id ON favorites (product_id);
