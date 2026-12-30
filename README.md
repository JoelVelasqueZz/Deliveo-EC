# Deliveo EC

[![Comprobar](https://github.com/JoelVelasqueZz/Deliveo-EC/actions/workflows/comprobar.yml/badge.svg)](https://github.com/JoelVelasqueZz/Deliveo-EC/actions/workflows/comprobar.yml)

Plataforma de pedidos de comida con varios restaurantes: una web para los cuatro roles y dos apps de Android. El cliente pide, el restaurante cocina, el repartidor entrega y el administrador lleva la plataforma.

[Descargar las apps](#descargar-las-apps) · [Arquitectura](#arquitectura) · [Decisiones técnicas](#decisiones-técnicas) · [Cómo ejecutarlo](#cómo-ejecutarlo-con-docker)

**In English:** Deliveo EC is an academic food delivery project: a React 19 web app for four roles, two Flutter apps for Android (customer and courier), and an API gateway in front of four Express services, each with its own PostgreSQL database. Order updates arrive live over SSE. Payments and data are simulated. Run it with `docker compose up --build --wait`. The documentation is in Spanish.

![Un pedido de principio a fin: el cliente paga en su app, el restaurante lo prepara en la web y el repartidor lo entrega con el PIN del cliente](documentos/capturas/demo.gif)

## Descargar las apps

Los APK del cliente y del repartidor están en la [versión 1.1.0](https://github.com/JoelVelasqueZz/Deliveo-EC/releases/tag/v1.1.0), para Android 7 o posterior.

**No funcionan solas.** Necesitan el proyecto encendido [sin Docker](documentos/instalacion-sin-docker.md) en una computadora del mismo wifi. Vienen con una dirección de ejemplo, `192.168.1.5`, que se cambia en **Servidor**.

## Capturas

Tomadas en una instalación limpia con datos de demostración: las personas, los restaurantes y los pedidos son inventados. El pedido se dibuja como una comanda de cocina, la misma en todas las cuentas.

![Portada de Deliveo EC, con un ceviche y la comanda de un pedido](documentos/capturas/inicio.webp)

| El cliente sigue su pedido | El restaurante lo prepara |
| --- | --- |
| ![Seguimiento de un pedido en camino, con el PIN de entrega](documentos/capturas/seguimiento.webp) | ![Pedidos nuevos, en preparación y listos de un restaurante](documentos/capturas/cocina.webp) |

| Lo que el administrador tiene por resolver | Las ventas de tres meses |
| --- | --- |
| ![Resumen del administrador, con reclamos y liquidaciones por revisar](documentos/capturas/resumen.webp) | ![Reporte de ventas del administrador](documentos/capturas/reportes.webp) |

**App del cliente:** el menú de un restaurante, un plato con sus extras y el pedido en camino, con su PIN.

![App del cliente: menú de un restaurante, un plato con extras y un pedido en camino](documentos/capturas/app-cliente.webp)

**App del repartidor:** los pedidos disponibles, la entrega con el PIN del cliente y lo ganado en el día.

![App del repartidor: pedidos disponibles, teclado del PIN y ganancias](documentos/capturas/app-repartidor.webp)

## Qué hace cada rol

| Rol | Dónde | Qué puede hacer |
| --- | --- | --- |
| **Cliente** | Web y app | Busca restaurantes, elige extras y paga con tarjeta, efectivo o transferencia. Puede programar el pedido. Lo sigue en vivo y después califica, deja propina o reporta un problema. |
| **Restaurante** | Web | Recibe los pedidos al momento, con sonido y una cuenta atrás para responder. Lleva su menú, horario, cupones y ventas, y puede pausar los pedidos. |
| **Repartidor** | Web y app | Toma entregas, las cierra con el PIN del cliente y ve lo que ganó y el efectivo que debe entregar. |
| **Administrador** | Web | Gestiona restaurantes, usuarios y cupones, resuelve reclamos, paga liquidaciones y saca reportes en PDF, Excel y CSV. |

## Arquitectura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="documentos/arquitectura-oscuro.png">
  <img alt="La web en React y las dos apps en Flutter llaman por REST y SSE a un gateway en Express, que reparte entre cuatro servicios en Node.js: pedidos, pagos, menús y cuentas. Cada uno tiene su base PostgreSQL con su propio usuario. Pedidos y pagos se avisan entre sí con reintentos. Gmail y Google son opcionales." src="documentos/arquitectura.png">
</picture>

La web y las apps solo hablan con el gateway. Los servicios se piden datos entre sí por HTTP, por rutas internas que el gateway no publica.

| Parte | Carpeta | Puerto | Base de datos |
| --- | --- | --- | --- |
| Web: React 19 y Vite | [`frontend`](frontend) | 5173 | |
| Apps de Android: Flutter | [`movil`](movil/README.md) | | |
| Gateway: única entrada a los servicios | [`backend/ms0-api-gateway`](backend/ms0-api-gateway) | 3000 | |
| Cuentas, sesiones y verificación en dos pasos | [`backend/ms1-autenticacion`](backend/ms1-autenticacion) | 3001 | `deliveo_autenticacion` |
| Restaurantes, menús, horarios y favoritos | [`backend/ms2-menu`](backend/ms2-menu) | 3002 | `deliveo_menu` |
| Pedidos, entregas, cupones, reseñas, reclamos y reportes | [`backend/ms3-pedidos`](backend/ms3-pedidos) | 3003 | `deliveo_pedidos` |
| Pagos y tarjetas guardadas | [`backend/ms4-pagos`](backend/ms4-pagos) | 3004 | `deliveo_pagos` |

## Decisiones técnicas

- **Una base y un usuario de PostgreSQL por servicio.** Ningún servicio lee las tablas de otro: pide los datos a su dueño. Cada usuario solo puede conectarse a su base ([`crear-bases.js`](base-de-datos/crear-bases.js)). Las cuatro bases viven en un mismo servidor, así que la separación es lógica.
- **Los avisos entre pedidos y pagos no se pierden.** El aviso se guarda en la misma transacción que el cambio y, si el otro servicio no responde, se reintenta en orden cada 5 segundos ([`eventos.js`](backend/ms3-pedidos/src/servicios/eventos.js)). Así ninguno se queda con medio cambio.
- **El dinero lo calcula el servidor y la base lo revisa.** Lo que paga el cliente y lo que recibe cada parte sale de [un solo archivo](backend/ms3-pedidos/src/servicios/precios.js), y las restricciones `orders_total_cuadra` y `orders_reparto_cuadra` rechazan un pedido que no cuadre al centavo.
- **En vivo con SSE, sin mandar datos del pedido.** El evento solo dice qué pasó y en qué pedido. La web o la app vuelven a pedirlo, y pasan por los mismos permisos que cualquier consulta ([`en-vivo.js`](backend/ms3-pedidos/src/controladores/en-vivo.js)).

El resto está en la [guía de desarrollo](documentos/guia-desarrollo.md).

## Cómo ejecutarlo con Docker

No hay que configurar nada y sirve igual en Windows, Mac y Linux. **Necesitas** [Git](https://git-scm.com/downloads) y [Docker Desktop](https://www.docker.com/products/docker-desktop/) abierto. En Linux sirve Docker Engine 25 o posterior.

**1. Descarga el proyecto.**

```powershell
git clone https://github.com/JoelVelasqueZz/Deliveo-EC.git
cd Deliveo-EC
```

**2. Enciéndelo.** La primera vez tarda unos minutos. Está listo cuando el comando termina y los servicios salen como `Healthy`.

```powershell
docker compose up --build --wait
```

**3. Crea las cuentas y la actividad.** Añade una cuenta por cada rol y tres meses de pedidos, reseñas, reclamos y liquidaciones de personas inventadas.

```powershell
docker compose run --rm demo
```

**4. Abre <http://localhost:5180>** y entra con una de las cuentas de prueba.

| Para | Comando |
| --- | --- |
| Apagarlo | `docker compose down` |
| Encenderlo otra vez, con los mismos datos | `docker compose up --wait` |
| Borrarlo por completo, con sus datos | `docker compose down --volumes` |
| Leer los correos que habría enviado | `docker compose cp pedidos:/datos/correos correos-pedidos` y `docker compose cp autenticacion:/datos/correos correos-cuenta` |

El último comando falla si todavía no se ha creado ningún correo de ese tipo.

**Si algo falla**

- *No se puede conectar con Docker:* abre Docker Desktop y espera a que diga que está en marcha.
- *El puerto 5180 está ocupado:* cierra el programa que lo usa y repite el paso 2.
- *Otro error:* `docker compose logs` muestra qué pasó.

### Cuentas para probar

Solo existen si alguien ejecuta el comando `demo`. Entran directo, sin códigos ni verificación, y sus correos terminan en `.example`, un dominio que no existe: nunca reciben mensajes.

| Rol | Correo | Lo que ya tiene |
| --- | --- | --- |
| Cliente | `cliente@deliveo.example` | Pedidos, favoritos, direcciones y un cupón por un reclamo |
| Repartidor | `repartidor@deliveo.example` | Entregas disponibles, ganancias y calificaciones |
| Administrador | `admin@deliveo.example` | Reclamos y liquidaciones por resolver, y reportes de tres meses |
| Restaurantes | `la-esquina-naranja@deliveo.example`<br>`palillo-cometa@deliveo.example`<br>`brote-contento@deliveo.example`<br>`limon-marinero@deliveo.example`<br>`dulce-trasnoche@deliveo.example` | Pedidos en cocina, ventas y reseñas |

La contraseña es la misma para todas: con Docker, `Deliveo-Demo-2026`; sin Docker, la de `cuentas-demo.txt`. La de Docker es pública porque esa instalación solo se abre en tu computadora. Para poner otra, de 8 caracteres o más, define la variable `CLAVE_DEMO` antes de crear las cuentas.

### Probar un pedido completo

Abre cada cuenta en un navegador distinto o en una ventana de incógnito, porque la sesión se comparte entre pestañas.

1. **Cliente:** elige un restaurante abierto, llena el carrito y paga. Dos abren las 24 horas. La tarjeta guardada acepta cualquier código de 3 dígitos. Con una nueva, usa `4111 1111 1111 1111` y cualquier fecha futura: el pago se aprueba. Con `4000 0000 0000 0002` se rechaza.
2. **Restaurante:** el pedido aparece solo, con sonido. Acéptalo con los minutos de preparación y márcalo como listo. Si nadie responde en 10 minutos, se cancela y se devuelve el dinero.
3. **Repartidor:** acepta la entrega, recógela y pide al cliente su PIN de 4 dígitos, que está en el detalle del pedido.
4. **Cliente:** descarga el comprobante, califica el pedido, deja una propina o reporta un problema.
5. **Administrador:** mira la comisión, resuelve reclamos y revisa el efectivo de los repartidores y las liquidaciones.

### Más

- [Instalarlo sin Docker](documentos/instalacion-sin-docker.md), para cambiar el código, usar las apps o usarlo en el wifi de casa.
- [Usar tus credenciales de Google y Gmail](documentos/google-y-gmail.md).
- [Renovar los datos, crear usuarios y ver qué correos envía](documentos/uso.md).

## Qué es real, qué es simulado y qué falta

**Real**

- Los pedidos en vivo, el PIN de entrega, la verificación en dos pasos y los permisos.
- Los reembolsos, comisiones, propinas y liquidaciones se calculan y se guardan, aunque no se mueve dinero.
- Entrar con Google, si pones tus credenciales.

**Simulado**

- Los pagos con tarjeta y las transferencias: no hay ningún banco detrás. Usa solo las tarjetas de prueba.
- Los restaurantes, personas, direcciones, pedidos y reseñas de ejemplo son inventados.
- Los correos se guardan en una carpeta. Solo se envían si pones tu cuenta de Gmail.
- Los comprobantes no tienen validez tributaria.
- Algunas fotos de comida están hechas con inteligencia artificial: [origen y licencias](documentos/creditos-imagenes.md).

**Qué falta**

- No hay una demo en línea.
- Las apps avisan mientras están abiertas o minimizadas, no cerradas, y no están en Play Store: [lo que falta para publicarlas](movil/README.md#lo-que-falta-para-publicarlas).
- No hay mapa del repartidor: la hora de llegada es una estimación.
- Las pruebas de las apps todavía no corren en la integración continua.

## Más documentación

- [Apps de Android](movil/README.md): compilarlas, instalarlas y probarlas.
- [Guía de desarrollo](documentos/guia-desarrollo.md): organización del código, decisiones, pruebas y cómo se reparte el dinero.
- [Bases de datos](base-de-datos/README.md): qué guarda cada una y qué hace cada script.
- [Guía de calidad](documentos/guia-calidad.md).

## Mi rol y créditos

Proyecto académico de Programación Web, sexto semestre, hecho por **Joel Velásquez** ([@JoelVelasqueZz](https://github.com/JoelVelasqueZz)).

## Licencia

El código propio está bajo la [licencia MIT](LICENSE). Las [fotos de terceros](documentos/creditos-imagenes.md) conservan su licencia, y las tipografías Asap y Sansita, la SIL Open Font License.
