-- Base deliveo_autenticacion (ms1-autenticacion): cuentas y sesiones.
-- Los demás servicios guardan el id de un usuario, pero sus datos se piden por la API de ms1-autenticacion.

CREATE FUNCTION update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(255) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  has_password boolean,
  name varchar(255) NOT NULL,
  phone varchar(20),
  role varchar(50) DEFAULT 'customer',
  is_active boolean DEFAULT true,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp DEFAULT CURRENT_TIMESTAMP,
  last_login timestamp,
  profile_image varchar(500),
  two_factor_enabled boolean DEFAULT false,
  two_factor_method varchar(20),
  totp_secret varchar(255),
  google_id varchar(255) UNIQUE
);
COMMENT ON COLUMN users.has_password IS
  'true: la persona eligió una contraseña. false: no tiene (cuenta creada solo con Google). NULL: cuenta antigua enlazada con Google, no se sabe; pasa a true si entra con contraseña';
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  token varchar(500) NOT NULL UNIQUE,
  expires_at timestamp NOT NULL,
  is_revoked boolean DEFAULT false,
  device_info varchar(500),
  ip_address varchar(45),
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_refresh_tokens_expires_at ON refresh_tokens (expires_at);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);

CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token varchar(255) NOT NULL UNIQUE,
  expires_at timestamp NOT NULL,
  is_used boolean DEFAULT false,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON COLUMN password_reset_tokens.token IS 'Huella SHA-256 del enlace, nunca el enlace';
CREATE INDEX idx_password_reset_tokens_user_id ON password_reset_tokens (user_id);

-- Histórico: desde la sesión 1 los códigos viven en memoria y no se escribe en esta tabla.
CREATE TABLE two_factor_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  code varchar(6) NOT NULL,
  expires_at timestamp NOT NULL,
  attempts integer DEFAULT 0,
  is_used boolean DEFAULT false,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_2fa_user_id ON two_factor_codes (user_id);
