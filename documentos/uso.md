# Datos, cuentas y correos

Para una instalación ya encendida, con [Docker](../README.md#cómo-ejecutarlo-con-docker) o [sin él](instalacion-sin-docker.md).

## Renovar o borrar los datos de ejemplo

| Para | Con Docker | Sin Docker |
| --- | --- | --- |
| Renovar la actividad hasta hoy | `docker compose run --rm demo` | `node base-de-datos/demo.js` |
| Borrar la actividad y dejar las cuentas | `docker compose run --rm demo --deshacer` | `node base-de-datos/demo.js --deshacer` |
| Borrar también las cuentas de prueba | `docker compose run --rm demo --quitar` | `node base-de-datos/demo.js --quitar` |

Los pedidos en curso se quedan quietos con el paso de los días: renueva la actividad antes de enseñar el proyecto. Ninguno de estos comandos toca las cuentas ni los pedidos que hagas tú.

## Registrar un cliente nuevo

En la web pulsa **Registrarse**, y en la app, **Crear una cuenta**. Escribe nombre, correo y contraseña. Entra al momento, sin confirmar el correo. Usa un correo tuyo o uno inventado que termine en `.example`: si [activas Gmail](google-y-gmail.md#enviar-correos-con-gmail), los mensajes salen de verdad.

## Nombrar un administrador o un repartidor

La persona se registra primero como cliente. Después hay dos formas:

- **Desde el panel:** entra como administrador, abre **Usuarios** y cambia su rol.
- **Desde la terminal,** si todavía no hay ningún administrador. El rol es `admin`, `repartidor` o `cliente`:

  | Con Docker | Sin Docker |
  | --- | --- |
  | `docker compose run --rm cuentas nombrar ana@correo.example repartidor` | `node base-de-datos/nombrar.js ana@correo.example repartidor` |

La persona tiene que volver a iniciar sesión. La cuenta de un restaurante la crea el administrador en **Restaurantes**.

## Correos y notificaciones

Lo que pasa con un pedido llega como **notificación**, en la campana y en la pantalla. En la web, el botón **Activar** de la página de Notificaciones hace que también avise el navegador. En las apps llegan como notificaciones de Android, abiertas o minimizadas.

El **correo** queda para lo que conviene guardar:

| Correo | Cuándo sale |
| --- | --- |
| Comprobante del pedido, con su PDF | Una vez, al entregarse o retirarse |
| Pedido cancelado, con el motivo y qué pasa con el pago | Al cancelarse |
| Resultado de la devolución de una transferencia | Cuando el administrador la resuelve |
| Código para entrar | Con la verificación en dos pasos por correo |
| Recuperar la contraseña | Al pedirlo |
| Cuenta nueva de un restaurante | Cuando el administrador la crea |

![Correo con el comprobante de un pedido y su PDF](capturas/comprobante.webp)

El comprobante no tiene validez tributaria: no es una factura.
