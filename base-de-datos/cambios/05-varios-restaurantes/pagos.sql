-- Sesión 5: la propina que se deja después de la entrega es un cobro aparte del pedido.

ALTER TABLE payments ADD COLUMN kind varchar(20) NOT NULL DEFAULT 'order' CHECK (kind IN ('order', 'tip'));
DROP INDEX payments_un_cobro_por_pedido;
-- Ni el pedido ni su propina se pueden cobrar dos veces, aunque lleguen dos peticiones a la vez
CREATE UNIQUE INDEX payments_un_cobro_por_pedido ON payments (order_id, kind) WHERE status = 'completed';
