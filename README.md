# Deliveo EC

[![Comprobar](https://github.com/JoelVelasqueZz/Deliveo-EC/actions/workflows/comprobar.yml/badge.svg)](https://github.com/JoelVelasqueZz/Deliveo-EC/actions/workflows/comprobar.yml)

Plataforma de pedidos de comida con varios restaurantes, con web y dos apps de Android. Un pedido pasa por cuatro cuentas: el cliente pide, el restaurante cocina, el repartidor entrega y el administrador lleva la plataforma.

![Portada de Deliveo EC, con un ceviche y la comanda de un pedido](documentos/capturas/inicio.webp)

> **Proyecto académico de portafolio.** Los restaurantes son inventados y no se mueve dinero de verdad. Lee [qué es real y qué es simulado](#qué-es-real-y-qué-es-simulado).

**In English.** Deliveo EC is a food delivery platform with several restaurants, built as an academic portfolio project. It has a React 19 web app for the four roles, two Flutter apps for Android (customer and courier), an API gateway and four Express services, each with its own PostgreSQL database. Order updates arrive live over SSE. To try it, run `docker compose up --build --wait`, then `docker compose run --rm demo` to create one account per role and three months of sample activity, and open <http://localhost:5180>. The accounts and their password are listed [below](#cuentas-para-probar). The interface and the docs are in Spanish.

## Contenido

- [Qué hace cada rol](#qué-hace-cada-rol)
- [Cómo se ve](#cómo-se-ve)
- [Cómo está hecha](#cómo-está-hecha)
- [Instalarla con Docker](#instalarla-con-docker), lo más rápido
- [Instalarla sin Docker](#instalarla-sin-docker)
- [Cuentas para probar](#cuentas-para-probar)
- [Probar un pedido completo](#probar-un-pedido-completo)
- [Correos y notificaciones](#correos-y-notificaciones)
- [Usar tus credenciales de Google y Gmail](#usar-tus-credenciales-de-google-y-gmail)
- [Qué es real y qué es simulado](#qué-es-real-y-qué-es-simulado)
- [Más documentación](#más-documentación)

## Qué hace cada rol

| Rol | Dónde | Qué puede hacer |
| --- | --- | --- |
| **Cliente** | Web y app | Busca restaurantes, elige extras y paga con tarjeta, efectivo o transferencia. Puede programar el pedido para otra hora. Lo sigue en vivo y después califica, deja propina o reporta un problema. |
| **Restaurante** | Web | Recibe los pedidos al momento, con sonido y una cuenta atrás para responder. Lleva su menú, horario, cupones y ventas, y puede pausar los pedidos. |
| **Repartidor** | Web y app | Toma entregas, las cierra con el PIN del cliente y ve lo que ganó y el efectivo que debe entregar. |
| **Administrador** | Web | Gestiona restaurantes, usuarios y cupones, resuelve reclamos, paga liquidaciones y saca reportes en PDF, Excel y CSV. |

## Cómo se ve

El pedido se dibuja como una comanda de cocina, la misma en todas las cuentas.

| El cliente la sigue | El restaurante la prepara |
| --- | --- |
| ![Seguimiento de un pedido en camino, con el PIN de entrega](documentos/capturas/seguimiento.webp) | ![Pedidos nuevos, en preparación y listos de un restaurante](documentos/capturas/cocina.webp) |

El administrador ve lo que tiene por resolver y las ventas de toda la plataforma:

| Lo que espera hoy | Las ventas de tres meses |
| --- | --- |
| ![Resumen del administrador, con reclamos y liquidaciones por revisar](documentos/capturas/resumen.webp) | ![Reporte de ventas del administrador](documentos/capturas/reportes.webp) |

**App del cliente:** el menú de un restaurante, un plato con sus extras y el pedido en camino, con su PIN.

![App del cliente: menú de un restaurante, un plato con extras y un pedido en camino](documentos/capturas/app-cliente.webp)

**App del repartidor:** los pedidos disponibles, la entrega con el PIN del cliente y lo ganado en el día.

![App del repartidor: pedidos disponibles, teclado del PIN y ganancias](documentos/capturas/app-repartidor.webp)

## Cómo está hecha

La web y las apps solo hablan con el gateway. Él comprueba la sesión y pasa cada petición al servicio que toca.

![Diagrama: la web y las dos apps hablan con el gateway, que reparte entre cuatro servicios, cada uno con su base](documentos/arquitectura.svg)

| Parte | Carpeta | Puerto | Base de datos |
| --- | --- | --- | --- |
| Web: React 19 y Vite | `frontend` | 5173 | |
| Apps de Android: Flutter | `movil/cliente`, `movil/repartidor` | | |
| Gateway: única entrada a los servicios | `backend/ms0-api-gateway` | 3000 | |
| Cuentas, sesiones y verificación en dos pasos | `backend/ms1-autenticacion` | 3001 | `deliveo_autenticacion` |
| Restaurantes, menús, horarios y favoritos | `backend/ms2-menu` | 3002 | `deliveo_menu` |
| Pedidos, entregas, cupones, reseñas, reclamos, avisos y reportes | `backend/ms3-pedidos` | 3003 | `deliveo_pedidos` |
| Pagos y tarjetas guardadas | `backend/ms4-pagos` | 3004 | `deliveo_pagos` |

Los servicios están hechos con Node.js y Express, y las bases son PostgreSQL. Cada base tiene su propio usuario, que no puede entrar a las demás. Si un servicio está caído, lo pendiente se guarda y se reintenta, así que el pedido no se pierde.

## Instalarla con Docker

Es el camino recomendado: no hay que configurar nada y sirve igual en Windows, Mac y Linux.

**Necesitas** [Git](https://git-scm.com/downloads) y [Docker Desktop](https://www.docker.com/products/docker-desktop/) abierto. En Linux sirve Docker Engine 25 o posterior.

**1. Descarga el proyecto.** En una terminal:

```powershell
git clone https://github.com/JoelVelasqueZz/Deliveo-EC.git
cd Deliveo-EC
```

**2. Enciéndela.** La primera vez tarda unos minutos:

```powershell
docker compose up --build --wait
```

Está lista cuando el comando termina y los servicios salen como `Healthy`.

**3. Crea las cuentas y la actividad.** Hasta aquí solo hay restaurantes con su menú:

```powershell
docker compose run --rm demo
```

Añade una cuenta por cada rol y tres meses de pedidos, reseñas, reclamos y liquidaciones de personas inventadas.

**4. Abre <http://localhost:5180>** y entra con cualquiera de las [cuentas para probar](#cuentas-para-probar). La contraseña de todas es `Deliveo-Demo-2026`. Después puedes [hacer un pedido completo](#probar-un-pedido-completo).

| Para | Comando |
| --- | --- |
| Apagarla | `docker compose down` |
| Encenderla otra vez, con los mismos datos | `docker compose up --wait` |
| Borrarla por completo, con sus datos | `docker compose down --volumes` |
| Leer los correos que habría enviado | `docker compose cp pedidos:/datos/correos correos-pedidos` y `docker compose cp autenticacion:/datos/correos correos-cuenta` |

El último comando falla si todavía no se ha creado ningún correo de ese tipo.

**Si algo falla**

- *No se puede conectar con Docker:* abre Docker Desktop y espera a que diga que está en marcha.
- *El puerto 5180 está ocupado:* cierra el programa que lo usa y repite el paso 2.
- *Otro error:* `docker compose logs` muestra qué pasó.

## Instalarla sin Docker

Para cambiar el código, usar las apps o poner tus credenciales. Los comandos son para PowerShell, en Windows, y se ejecutan desde la carpeta del proyecto. En Mac o Linux es más fácil usar Docker.

**Necesitas:**

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org) 22 o posterior
- [PostgreSQL](https://www.postgresql.org/download/) 16 o posterior, encendido. Guarda la contraseña que elijas al instalarlo: es la del usuario `postgres`.

### 1. Descargar el proyecto e instalar las dependencias

```powershell
git clone https://github.com/JoelVelasqueZz/Deliveo-EC.git
cd Deliveo-EC
foreach ($c in 'backend/ms0-api-gateway','backend/ms1-autenticacion','backend/ms2-menu','backend/ms3-pedidos','backend/ms4-pagos','frontend') { Push-Location $c; npm ci; Pop-Location }
```

Si PowerShell dice que la ejecución de scripts está deshabilitada, escribe `npm.cmd` en lugar de `npm`.

### 2. Crear las bases y los archivos `.env`

Abre PowerShell **como administrador**, entra en la carpeta del proyecto y ejecuta:

```powershell
node base-de-datos/crear-bases.js --accesos
```

Pregunta el servidor, el puerto y el usuario: pulsa Enter en los tres para aceptar lo que propone. Después pide la contraseña de `postgres`, que no guarda.

Al terminar habrá creado las cuatro bases, un usuario para cada una y el archivo `.env` de los cinco servicios, con claves aleatorias. **No tienes que escribir ninguna clave a mano.**

`--accesos` añade unas reglas a `pg_hba.conf` para que cada usuario solo pueda entrar a su base. Afectan solo a los usuarios de Deliveo, y al lado queda una copia del archivo anterior.

### 3. Poner los restaurantes de ejemplo

```powershell
node base-de-datos/ejemplo.js
```

Crea cinco restaurantes con horario, menú, extras y cupones. Dos abren las 24 horas, para que siempre haya dónde pedir.

### 4. Crear las cuentas y la actividad

```powershell
node base-de-datos/demo.js
```

Crea las [cuentas para probar](#cuentas-para-probar) y tres meses de actividad. La contraseña es distinta en cada instalación: queda en el archivo `cuentas-demo.txt`, en la carpeta del proyecto, que Git no sube.

Si prefieres empezar sin datos de ejemplo, salta este paso y crea el administrador con `node base-de-datos/crear-admin.js`.

### 5. Encenderla

```powershell
foreach ($c in 'ms0-api-gateway','ms1-autenticacion','ms2-menu','ms3-pedidos','ms4-pagos') { Start-Process cmd -ArgumentList '/k npm start' -WorkingDirectory backend/$c }
Start-Process cmd -ArgumentList '/k npm run dev' -WorkingDirectory frontend
```

Se abren seis ventanas, una por servicio y otra para la web. Cuando la de la web muestre su dirección, abre <http://localhost:5173>. Para apagar todo, cierra esas ventanas.

**Si algo falla**

- *El paso 2 solo dice `Error:`, sin nada más:* PostgreSQL está apagado. Enciéndelo en Servicios de Windows.
- *El paso 2 dice que falló la autenticación (`password`):* la contraseña de `postgres` no es esa. Repítelo: se puede ejecutar varias veces sin perder nada.
- *`EADDRINUSE`:* ya hay algo usando ese puerto, quizá otra ventana de Deliveo.

### Usarla en el wifi de casa

Con los pasos 1 a 4 hechos, abre `iniciar-deliveo.bat` con doble clic, en lugar del paso 5. Enciende todo y muestra la dirección para entrar desde un celular u otra computadora del mismo wifi. Para apagarla, cierra esa ventana o abre `detener-deliveo.bat`.

- Windows debe tener ese wifi como **red privada**. En una red pública no enciende nada y explica cómo cambiarlo.
- El firewall debe dejar entrar a la web y al gateway, que son los únicos que salen a la red. En PowerShell como administrador:

  ```powershell
  New-NetFirewallRule -DisplayName 'Deliveo EC en casa' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000,5173 -Profile Private -RemoteAddress LocalSubnet
  ```

- Va sin HTTPS: úsala así solo en un wifi de confianza. Entrar con Google solo funciona desde `http://localhost:5173`, en la misma computadora.

### Instalar las apps de Android

Con la aplicación encendida sin Docker, sigue los pasos de [movil/README.md](movil/README.md): explica cómo compilarlas, instalarlas y usarlas por cable o por wifi.

## Cuentas para probar

Solo existen si alguien ejecuta el comando `demo`. Entran directo, sin códigos ni verificación, y sus correos terminan en `.example`, un dominio que no existe: nunca reciben mensajes.

| Rol | Correo | Lo que ya tiene |
| --- | --- | --- |
| Cliente | `cliente@deliveo.example` | Pedidos, favoritos, direcciones y un cupón por un reclamo |
| Repartidor | `repartidor@deliveo.example` | Entregas disponibles, ganancias y calificaciones |
| Administrador | `admin@deliveo.example` | Reclamos y liquidaciones por resolver, y reportes de tres meses |
| Restaurantes | `la-esquina-naranja@deliveo.example`<br>`palillo-cometa@deliveo.example`<br>`brote-contento@deliveo.example`<br>`limon-marinero@deliveo.example`<br>`dulce-trasnoche@deliveo.example` | Pedidos en cocina, ventas y reseñas |

La contraseña es la misma para todas: con Docker, `Deliveo-Demo-2026`; sin Docker, la de `cuentas-demo.txt`. La de Docker es pública porque esa instalación solo se abre en tu computadora. Para poner otra, de 8 caracteres o más, define la variable `CLAVE_DEMO` antes de crear las cuentas.

### Renovar o borrar los datos de ejemplo

| Para | Con Docker | Sin Docker |
| --- | --- | --- |
| Renovar la actividad hasta hoy | `docker compose run --rm demo` | `node base-de-datos/demo.js` |
| Borrar la actividad y dejar las cuentas | `docker compose run --rm demo --deshacer` | `node base-de-datos/demo.js --deshacer` |
| Borrar también las cuentas de prueba | `docker compose run --rm demo --quitar` | `node base-de-datos/demo.js --quitar` |

Los pedidos en curso se quedan quietos con el paso de los días: renueva la actividad antes de enseñar el proyecto. Ninguno de estos comandos toca las cuentas ni los pedidos que hagas tú.

### Registrar un cliente nuevo

En la web pulsa **Registrarse**, y en la app, **Crear una cuenta**. Escribe nombre, correo y contraseña. Entra al momento, sin confirmar el correo. Usa un correo tuyo o uno inventado que termine en `.example`: si [activas Gmail](#enviar-correos-con-gmail), los mensajes salen de verdad.

### Nombrar un administrador o un repartidor

La persona se registra primero como cliente. Después hay dos formas:

- **Desde el panel:** entra como administrador, abre **Usuarios** y cambia su rol.
- **Desde la terminal,** si todavía no hay ningún administrador. El rol es `admin`, `repartidor` o `cliente`:

  | Con Docker | Sin Docker |
  | --- | --- |
  | `docker compose run --rm cuentas nombrar ana@correo.example repartidor` | `node base-de-datos/nombrar.js ana@correo.example repartidor` |

La persona tiene que volver a iniciar sesión. La cuenta de un restaurante la crea el administrador en **Restaurantes**.

## Probar un pedido completo

Usa las [cuentas para probar](#cuentas-para-probar). Abre cada una en un navegador distinto o en una ventana de incógnito, porque la sesión se comparte entre pestañas.

1. **Cliente:** elige un restaurante abierto, llena el carrito y paga. Dos abren las 24 horas. La tarjeta guardada acepta cualquier código de 3 dígitos. Con una nueva, usa `4111 1111 1111 1111` y cualquier fecha futura: el pago se aprueba. Con `4000 0000 0000 0002` se rechaza.
2. **Restaurante:** el pedido aparece solo, con sonido. Acéptalo con los minutos de preparación y márcalo como listo. Si nadie responde en 10 minutos, se cancela y se devuelve el dinero.
3. **Repartidor:** acepta la entrega, recógela y pide al cliente su PIN de 4 dígitos, que está en el detalle del pedido.
4. **Cliente:** descarga el comprobante, califica el pedido, deja una propina o reporta un problema.
5. **Administrador:** mira la comisión, resuelve reclamos y revisa el efectivo de los repartidores y las liquidaciones.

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

![Correo con el comprobante de un pedido y su PDF](documentos/capturas/comprobante.webp)

El comprobante no tiene validez tributaria: no es una factura.

## Usar tus credenciales de Google y Gmail

Es opcional: sin ellas funciona todo lo demás. Sirve para la instalación [sin Docker](#instalarla-sin-docker), en los archivos `.env` que creó el paso 2.

| Para | Archivo | Variable | Ejemplo ficticio |
| --- | --- | --- | --- |
| Entrar con Google | `backend/ms1-autenticacion/.env` | `GOOGLE_CLIENT_ID` | `000000000000-ejemplo.apps.googleusercontent.com` |
| | | `GOOGLE_CLIENT_SECRET` | `el-secreto-que-te-da-google` |
| Enviar correos | `backend/ms1-autenticacion/.env` **y** `backend/ms3-pedidos/.env` | `MAIL_MODE` | `gmail` |
| | | `GMAIL_USER` | `mi-correo@gmail.example` |
| | | `GMAIL_APP_PASSWORD` | `abcdefghijklmnop` |

Esas líneas ya están en cada archivo: ábrelo con un editor de texto y escribe el valor después del `=`, sin comillas ni espacios. Guarda y reinicia los servicios.

> **No subas nunca un `.env`.** Git ya los ignora. Los `.env.example` sí se suben: deja ahí los valores vacíos.

### Entrar con Google

1. En [Google Cloud](https://console.cloud.google.com/auth/clients), crea un proyecto y completa los datos que pide de la aplicación. Como público, elige **Externo**.
2. En **Público**, añade como usuarios de prueba los correos con los que vas a entrar. Mientras la aplicación esté en modo de prueba, Google rechaza a los demás.
3. En **Clientes**, crea un cliente de tipo **Aplicación web** y añade esta dirección en **URI de redireccionamiento autorizados**, exactamente así:

   ```text
   http://localhost:3000/api/auth/google/callback
   ```

4. Copia el ID y el secreto en `backend/ms1-autenticacion/.env`:

   ```ini
   GOOGLE_CLIENT_ID=000000000000-ejemplo.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=el-secreto-que-te-da-google
   GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback
   ```

   `GOOGLE_CALLBACK_URL` ya viene puesta y debe ser igual a la del paso 3. Si no coinciden, Google responde `redirect_uri_mismatch`.

### Enviar correos con Gmail

Por defecto los correos no se envían: se guardan en `backend/ms1-autenticacion/correos-locales` y `backend/ms3-pedidos/correos-locales`. Para enviarlos de verdad:

1. Activa la [verificación en dos pasos](https://myaccount.google.com/signinoptions/two-step-verification) en la cuenta de Gmail que los va a enviar.
2. Crea una [contraseña de aplicación](https://myaccount.google.com/apppasswords). Son 16 letras y **no es la contraseña de tu cuenta**. Si la opción no aparece, mira [la ayuda de Google](https://support.google.com/accounts/answer/185833?hl=es).
3. Escribe lo mismo en `backend/ms1-autenticacion/.env`, que envía los correos de la cuenta, y en `backend/ms3-pedidos/.env`, que envía los de los pedidos:

   ```ini
   MAIL_MODE=gmail
   GMAIL_USER=mi-correo@gmail.example
   GMAIL_APP_PASSWORD=abcdefghijklmnop
   ```

Para dejar de enviarlos, vuelve a poner `MAIL_MODE=archivo`.

## Qué es real y qué es simulado

| | Cómo funciona aquí |
| --- | --- |
| **Pagos con tarjeta** | Simulados. No hay ningún banco detrás: usa solo las tarjetas de prueba, nunca una de verdad. |
| **Transferencias** | Simuladas. Se sube un comprobante y alguien lo revisa, pero la cuenta bancaria no existe. |
| **Reembolsos, comisiones, propinas y liquidaciones** | Se calculan y se guardan de verdad, pero no se mueve dinero. |
| **Restaurantes, personas, direcciones, pedidos y reseñas de ejemplo** | Inventados, sin relación con negocios ni personas reales. |
| **Comprobantes** | Con los montos del pedido, pero sin validez tributaria. |
| **Fotos de comida** | Unas son de fotógrafos con licencia libre y otras están hechas con inteligencia artificial: [origen y licencias](documentos/creditos-imagenes.md). |
| **Correos** | Se guardan en una carpeta. Solo se envían si pones tu cuenta de Gmail. |
| **Entrar con Google** | Real, con tus credenciales. |
| **Pedidos en vivo, PIN de entrega, dos pasos y permisos** | Reales: funcionan como en una aplicación en uso. |

Las apps no están en Play Store y avisan mientras están abiertas o minimizadas, no cerradas: [lo que falta para publicarlas](movil/README.md#lo-que-falta-para-publicarlas).

## Más documentación

- [Apps de Android](movil/README.md): instalarlas, usarlas por cable o wifi y probarlas.
- [Guía de desarrollo](documentos/guia-desarrollo.md): organización del código, decisiones, pruebas y cómo se reparte el dinero de cada pedido.
- [Bases de datos](base-de-datos/README.md): qué guarda cada una y qué hace cada script.
- [Guía de calidad](documentos/guia-calidad.md).
