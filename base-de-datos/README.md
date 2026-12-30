# Bases de datos

Cada servicio con datos tiene su base y un usuario de PostgreSQL con el mismo nombre. Ese usuario solo entra a su base, y ningún servicio consulta tablas de otro: lo que necesita lo pide por su API (rutas `/interno`, que el gateway no publica).

| Base y usuario | Servicio | Tablas |
| --- | --- | --- |
| `deliveo_autenticacion` | `ms1-autenticacion` | `users`, `refresh_tokens`, `password_reset_tokens`, `two_factor_codes` |
| `deliveo_menu` | `ms2-menu` | `restaurants`, `restaurant_hours`, `categories`, `products`, `product_extras`, `favorites` |
| `deliveo_pedidos` | `ms3-pedidos` | `orders`, `order_items`, `order_item_extras`, `order_status_history`, `addresses`, `coupons`, `coupon_usage`, `reviews`, `review_products`, `order_issues`, `settlements`, `courier_cash_receipts`, `courier_locations`, `order_events`, `notifications`, `pending_events` |
| `deliveo_pagos` | `ms4-pagos` | `payments`, `saved_cards`, `pending_events` |

El usuario `deliveo_pruebas` solo sirve para las pruebas: crea y borra bases `deliveo_pruebas_*`.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `autenticacion.sql`, `menu.sql`, `pedidos.sql`, `pagos.sql` | Tablas de cada base |
| `crear-bases.js` | Crea las bases, los usuarios y los `.env` que falten. Se puede repetir |
| `ejemplo.js`, `ejemplo.json` | Restaurantes, menús y cupones de ejemplo, sin datos personales |
| `crear-admin.js` | Crea una cuenta de administrador |
| `crear-cuenta-restaurante.js` | Crea la cuenta de un restaurante |
| `nombrar.js` | Cambia el rol de una cuenta ya registrada: administrador, repartidor o cliente |
| `demo.js`, `demostracion/` | Crea las cuentas para probar y tres meses de actividad. Se puede repetir y deshacer |
| `reglas-demo.js` | Comprueba que esa actividad sea coherente. Solo lee |
| `actualizar-sesion-5.js`, `cambios/` | Pasan una instalación de un solo restaurante a la plataforma con varios. Se puede repetir |
| `actualizar-nombres.js` | Cambia las rutas antiguas de las imágenes guardadas en la base por las actuales. Se puede repetir y deshacer |
| `poner-fotos.js` | Pone su foto a los platos de ejemplo que se instalaron sin ella. Respeta las que hayas puesto tú. Se puede repetir y deshacer |
| `migrar.js` | Copia los datos de la base antigua a las cuatro nuevas y compara el resultado |
| `esquema-antiguo.sql` | Esquema de la base antigua, `SistemaComida`. Lo usan las pruebas de `migrar.js` |

## Los datos de demostración

`demo.js` escribe en las cuatro bases a la vez y no envía ningún correo. Los comandos están en [datos, cuentas y correos](../documentos/uso.md#renovar-o-borrar-los-datos-de-ejemplo). Así se asegura de no tocar lo demás:

- **Sabe qué es suyo.** Todos sus identificadores terminan en `dec0de301e00`, y los de las cuentas para entrar en `dec0de301eac`. Solo borra filas con esas marcas.
- **Compara antes de guardar.** Toma una huella de todas las filas ajenas al empezar y otra al terminar. Si alguna cambió, no guarda nada. La única excepción es el contador de usos de los cupones, que suma al crear y resta al deshacer.
- **Respeta las cuentas que ya existían,** aunque usen los mismos correos: no cambia su contraseña ni les añade actividad.
- **Comprueba 39 reglas** con `reglas-demo.js`: horas en orden, un repartidor con una sola entrega a la vez, reseñas que concuerdan con sus estrellas y sus platos, montos que cuadran. Si una falla, tampoco guarda nada.

Las personas ficticias no pueden iniciar sesión. Con `--quitar`, una cuenta de prueba que tenga pedidos hechos a mano se desactiva en vez de borrarse. `demo.js --cambiar-clave` pone otra contraseña a las cuentas de prueba, después de pedir confirmación.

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
   node base-de-datos/crear-bases.js --accesos --sin-activar
   ```

3. Apaga los servicios y copia. No se guarda nada si alguna fila, suma o contenido no coincide:

   ```powershell
   node base-de-datos/migrar.js
   ```

4. Activa las bases nuevas:

   ```powershell
   node base-de-datos/crear-bases.js --activar
   ```

5. La base antigua guarda las rutas anteriores de las imágenes. Ponlas al día y enciende los servicios:

   ```powershell
   node base-de-datos/actualizar-nombres.js
   ```

`migrar.js --verificar` compara sin cambiar nada. `migrar.js --rehacer` vacía las bases nuevas y copia otra vez, pero se niega si ya tienen datos propios. Después del paso 5, `--verificar` avisa de que las imágenes no coinciden: es lo esperado. `actualizar-nombres.js --deshacer` devuelve las rutas anteriores.

### Qué cambia en la copia

- Los pedidos con tarjeta que tenían un pago completado, pero seguían como pendientes, quedan como pagados. Los totales no cambian.
- Todo lo existente queda asignado al restaurante "Restaurante principal". `actualizar-sesion-5.js` le pone después el nombre "La Esquina Naranja".
- `users.has_password` dice si la cuenta tiene contraseña propia. Queda vacío cuando no se puede saber, y se completa la primera vez que la persona entra con contraseña.

### Qué no se copia

- La columna `orders.payment_token`, sin uso y vacía.
- Las vistas `available_deliveries` y `delivery_person_orders`: mezclaban datos de varios servicios y nadie las usaba.
- La función `cleanup_expired_tokens`, que nadie llamaba.
- Los índices que repetían a otro.

## Volver a la base antigua

1. Apaga los servicios.
2. Vuelve al código anterior: `git switch --detach ed7a44d`. Ahí los servicios tienen sus nombres de entonces, así que hay que instalar sus dependencias otra vez.
3. Copia los `.env` del respaldo (`Respaldos Deliveo EC/sesion-3/env`) a su carpeta: `auth-service.env` va en `backend/auth-service/.env`, y así con los demás.
4. Enciende los servicios.

`SistemaComida` está como el día del cambio. Lo que se haya hecho después sigue en las bases nuevas, que tampoco se borran.
