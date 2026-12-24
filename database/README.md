# Bases de datos

Cada servicio con datos tiene su base y un usuario de PostgreSQL con el mismo nombre. Ese usuario solo entra a su base, y ningún servicio consulta tablas de otro: lo que necesita lo pide por su API (rutas `/interno`, que el gateway no publica).

| Base y usuario | Servicio | Tablas |
| --- | --- | --- |
| `deliveo_autenticacion` | `auth-service` | `users`, `refresh_tokens`, `password_reset_tokens`, `two_factor_codes` |
| `deliveo_menu` | `menu-service` | `restaurants`, `categories`, `products`, `product_extras`, `favorites` |
| `deliveo_pedidos` | `order-service` | `orders`, `order_items`, `order_item_extras`, `order_status_history`, `addresses`, `coupons`, `coupon_usage`, `notifications`, `pending_events` |
| `deliveo_pagos` | `payment-service` | `payments`, `saved_cards`, `pending_events` |

El usuario `deliveo_pruebas` solo sirve para las pruebas: crea y borra bases `deliveo_pruebas_*`.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `autenticacion.sql`, `menu.sql`, `pedidos.sql`, `pagos.sql` | Tablas de cada base |
| `crear-bases.js` | Crea las bases, los usuarios y los `.env` que falten. Se puede repetir |
| `ejemplo.js`, `ejemplo.json` | Menú y cupones de ejemplo, sin datos personales |
| `crear-admin.js` | Crea una cuenta de administrador |
| `migrar.js` | Copia los datos de la base antigua a las cuatro nuevas y compara el resultado |
| `schema.sql` | Esquema de la base antigua, `SistemaComida`. Lo usan las pruebas de `migrar.js` |

## Si un servicio no responde

- **Autenticación:** lo que necesita sesión responde 503. El menú público sigue funcionando.
- **Menú:** no se pueden crear pedidos. El resto sigue.
- **Pedidos o pagos:** el cambio se guarda junto con un aviso en `pending_events`, en la misma transacción. El aviso se reintenta cada 5 segundos hasta que el otro servicio lo recibe. Recibirlo dos veces no cambia nada.

Para ver los avisos que no se han entregado, en `deliveo_pedidos` o `deliveo_pagos`:

```sql
SELECT order_id, type, attempts, last_error, created_at FROM pending_events WHERE delivered_at IS NULL ORDER BY created_at;
```

## Pasar los datos de la base antigua

Solo hace falta si vienes de `SistemaComida`. El script la abre en modo de solo lectura y nunca la modifica.

1. Haz un respaldo con `pg_dump`.
2. Con los `.env` todavía apuntando a la base antigua, crea las nuevas sin activarlas:

   ```powershell
   node database/crear-bases.js --accesos --sin-activar
   ```

3. Apaga los servicios y copia. No se guarda nada si alguna fila, suma o contenido no coincide:

   ```powershell
   node database/migrar.js
   ```

4. Activa las bases nuevas y enciende los servicios:

   ```powershell
   node database/crear-bases.js --activar
   ```

`migrar.js --verificar` compara sin cambiar nada. `migrar.js --rehacer` vacía las bases nuevas y copia otra vez, pero se niega si ya tienen datos propios.

### Qué cambia en la copia

- Los pedidos con tarjeta que tenían un pago completado, pero seguían como pendientes, quedan como pagados. Los totales no cambian.
- Todo lo existente queda asignado al restaurante "Restaurante principal".
- `users.has_password` dice si la cuenta tiene contraseña propia. Queda vacío cuando no se puede saber, y se completa la primera vez que la persona entra con contraseña.

### Qué no se copia

- La columna `orders.payment_token`, sin uso y vacía.
- Las vistas `available_deliveries` y `delivery_person_orders`: mezclaban datos de varios servicios y nadie las usaba.
- La función `cleanup_expired_tokens`, que nadie llamaba.
- Los índices que repetían a otro.

## Volver a la base antigua

1. Apaga los servicios.
2. Vuelve al código anterior: `git switch main` mientras esta rama no esté unida a `main`; después, el commit `ed7a44d`.
3. Copia los `.env` del respaldo (`Respaldos Deliveo EC/sesion-3/env`) a su carpeta: `auth-service.env` va en `backend/auth-service/.env`, y así con los demás.
4. Enciende los servicios.

`SistemaComida` está como el día del cambio. Lo que se haya hecho después sigue en las bases nuevas, que tampoco se borran.
