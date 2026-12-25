# Deliveo EC

[![Comprobar](https://github.com/JoelVelasqueZz/Sistema-Comida-Online/actions/workflows/comprobar.yml/badge.svg)](https://github.com/JoelVelasqueZz/Sistema-Comida-Online/actions/workflows/comprobar.yml)

**In short.** Deliveo EC is a food delivery platform with several restaurants, built as an academic portfolio project. One order goes through four accounts: the customer orders, the restaurant cooks, the courier delivers and the admin runs the platform. It is a React 19 web app, an API gateway and four Express services, each with its own PostgreSQL database, with live order updates over SSE. Run `docker compose up --build --wait` and open <http://localhost:5180> to try it with sample restaurants and demo accounts. The interface and the docs below are in Spanish.

Plataforma de pedidos de comida con varios restaurantes. Un pedido pasa por cuatro cuentas: el cliente pide, el restaurante lo acepta y lo prepara, el repartidor lo entrega y el administrador controla la plataforma y su comisión.

> **Proyecto académico. Datos de ejemplo, sin relación con negocios reales.** Los pagos, reembolsos, comisiones y liquidaciones son simulados: no se mueve dinero. Las fotos de comida están hechas con inteligencia artificial, salvo unas pocas de Pexels: [origen y licencias](documentos/creditos-imagenes.md).

![Portada de Deliveo EC, con un ceviche y la comanda de un pedido](documentos/capturas/inicio.webp)

## Qué hace

- **Cliente:** busca restaurantes, elige extras, paga con tarjeta, efectivo o transferencia, programa el pedido para otra hora y lo sigue en vivo. Después califica, deja propina o reporta un problema.
- **Restaurante:** recibe los pedidos al momento, con sonido y una cuenta atrás para responder. Lleva su menú, horario, cupones y ventas, y puede pausar o avisar de que la cocina está ocupada.
- **Repartidor:** toma entregas, las cierra con el PIN del cliente y ve lo que ganó y el efectivo que debe entregar.
- **Administrador:** gestiona restaurantes, usuarios y cupones, resuelve reclamos, paga liquidaciones y saca reportes en PDF, Excel y CSV.

El pedido se dibuja como una comanda de cocina, la misma en las cuatro cuentas:

| El cliente la sigue | El restaurante la acepta |
| --- | --- |
| ![Seguimiento de un pedido en camino, con el PIN de entrega](documentos/capturas/seguimiento.webp) | ![Pedidos nuevos, en preparación y listos de un restaurante](documentos/capturas/cocina.webp) |

![La página de un restaurante, el seguimiento, la cocina y las entregas en un celular](documentos/capturas/celular.webp)

![Reporte de ventas del administrador](documentos/capturas/reportes.webp)

En Android, el cliente y el repartidor tienen además su propia app, hecha en Flutter: [cómo instalarlas](movil/README.md).

## Probarla con Docker

Es lo más rápido. Necesitas Git y [Docker Desktop](https://www.docker.com/products/docker-desktop/) encendido (en Linux sirve Docker Engine 25 o posterior). Los comandos son los mismos en Windows, Mac y Linux.

```powershell
git clone https://github.com/JoelVelasqueZz/Sistema-Comida-Online.git
cd Sistema-Comida-Online
docker compose up --build --wait
```

La primera vez tarda unos minutos. El comando termina cuando la aplicación está lista: abre <http://localhost:5180> y entra con cualquiera de estas cuentas. La contraseña de todas es `Deliveo-Demo-2026`:

| Rol | Correo |
| --- | --- |
| Cliente | `cliente@deliveo.example` |
| Repartidor | `repartidor@deliveo.example` |
| Administrador | `admin@deliveo.example` |
| Restaurantes | `la-esquina-naranja@deliveo.example`, `palillo-cometa@deliveo.example`, `brote-contento@deliveo.example`, `limon-marinero@deliveo.example`, `dulce-trasnoche@deliveo.example` |

Sigue los pasos de [Probar un pedido completo](#probar-un-pedido-completo).

- `docker compose down` la apaga. `docker compose up --wait` la vuelve a encender con los mismos datos.
- `docker compose down --volumes` la borra por completo.
- No envía correos: los guarda. Para leerlos, `docker compose cp pedidos:/datos/correos correos-pedidos`, y lo mismo con `autenticacion` para los de la cuenta.
- Solo se abre el puerto 5180 y solo en tu computadora. No usa ningún PostgreSQL que ya tengas.

La contraseña es pública porque las cuentas son de demostración. Para poner otra, de 8 caracteres o más, define `CLAVE_DEMO` antes del primer arranque.

## Cómo está hecha

![Diagrama: la web habla con el gateway, que reparte entre cuatro servicios, cada uno con su base](documentos/arquitectura.svg)

| Parte | Carpeta | Puerto |
| --- | --- | --- |
| Web (React) | `frontend` | 5173 |
| Gateway: la única puerta de entrada a los servicios | `backend/ms0-api-gateway` | 3000 |
| Cuentas y sesiones | `backend/ms1-autenticacion` | 3001 |
| Restaurantes, menú y favoritos | `backend/ms2-menu` | 3002 |
| Pedidos, reparto del dinero, cupones, reseñas, reclamos, avisos y reportes | `backend/ms3-pedidos` | 3003 |
| Pagos y tarjetas guardadas | `backend/ms4-pagos` | 3004 |

Algunas decisiones:

- **Una base por servicio.** Cada una tiene su usuario, y PostgreSQL rechaza a los demás. Más detalles en [base-de-datos/README.md](base-de-datos/README.md).
- **El dinero cuadra siempre.** El reparto entre restaurante, repartidor y plataforma se calcula en un solo archivo, y la base no acepta un pedido cuyas partes no sumen el total.
- **Si un servicio falla, el pedido no se pierde.** Lo que quedó pendiente de avisar a otro servicio se guarda en la misma transacción y se reintenta.
- **Los cambios llegan solos.** El estado del pedido viaja por SSE, sin recargar la página.
- **Cuentas protegidas.** Verificación en dos pasos por correo o aplicación, límite de intentos, sesiones que se revocan y permisos comprobados en cada ruta.
- **Pensada para todos.** Contraste AA en todas las pantallas, uso en celular desde 375 px y respeto por quien pide menos movimiento.

## Instalación sin Docker

Necesitas:

- [Node.js](https://nodejs.org) 22 o posterior
- [PostgreSQL](https://www.postgresql.org/download/) 16 o posterior, encendido, y la contraseña de su usuario `postgres`
- Git

Los comandos son para PowerShell, en Windows, y se ejecutan desde la carpeta del proyecto. En Mac o Linux es más fácil usar Docker. Si PowerShell no deja ejecutar `npm`, escribe `npm.cmd`.

### 1. Descargar e instalar las dependencias

```powershell
git clone https://github.com/JoelVelasqueZz/Sistema-Comida-Online.git
cd Sistema-Comida-Online
foreach ($c in 'backend/ms0-api-gateway','backend/ms1-autenticacion','backend/ms2-menu','backend/ms3-pedidos','backend/ms4-pagos','frontend') { Push-Location $c; npm ci; Pop-Location }
```

### 2. Crear las bases y los `.env`

Abre PowerShell como administrador para este paso:

```powershell
node base-de-datos/crear-bases.js --accesos
```

Pide la contraseña de `postgres`, que solo usa en ese momento y no guarda. Crea las cuatro bases, un usuario para cada una con una clave aleatoria, y los `.env` de los cinco servicios a partir de sus `.env.example`.

`--accesos` añade unas reglas a `pg_hba.conf` para que cada usuario solo pueda conectarse a su base. Afectan solo a los usuarios de Deliveo y deja al lado una copia del archivo anterior. Si no puede cambiarlo, muestra las líneas para que las añadas tú.

### 3. Poner los restaurantes de ejemplo

```powershell
node base-de-datos/ejemplo.js
```

Crea cinco restaurantes con su horario, su menú, extras y cupones. Dos abren las 24 horas y los otros tienen horario limitado, así que a cualquier hora hay donde pedir y se ve alguno cerrado. No incluye cuentas ni pedidos.

### 4. Crear las cuentas

No hay ninguna cuenta por defecto. Para probar los cuatro roles:

```powershell
node base-de-datos/crear-cuenta-restaurante.js --demo
```

Pide una contraseña y crea con ella `cliente@deliveo.example`, `repartidor@deliveo.example`, `admin@deliveo.example` y una cuenta por restaurante, como `la-esquina-naranja@deliveo.example`. Esos correos no existen y nunca reciben mensajes.

Para usar tus propios correos, crea el administrador con `node base-de-datos/crear-admin.js` y la cuenta de cada restaurante con `node base-de-datos/crear-cuenta-restaurante.js`. El administrador también puede crear restaurantes y sus cuentas desde su panel.

### 5. Encender

Abre una ventana por servicio y otra para la web:

```powershell
foreach ($c in 'ms0-api-gateway','ms1-autenticacion','ms2-menu','ms3-pedidos','ms4-pagos') { Start-Process cmd -ArgumentList '/k npm start' -WorkingDirectory backend/$c }
Start-Process cmd -ArgumentList '/k npm run dev' -WorkingDirectory frontend
```

La web queda en <http://localhost:5173>. Los clientes se registran ahí. Para tener otro repartidor, registra una cuenta y cámbiale el rol desde el panel de administrador, en Usuarios.

Para apagar todo, cierra esas ventanas.

### Usarla en el wifi de casa

En Windows, con los pasos 1 a 4 hechos, abre `iniciar-deliveo.bat` con doble clic. Enciende los servicios y la web, y muestra la dirección para entrar desde un celular u otra computadora del mismo wifi. Para apagarlos, cierra esa ventana o abre `detener-deliveo.bat`, que solo apaga lo que encendió el otro.

- A la red solo salen la web (5173) y el gateway (3000). Los demás servicios escuchan en `127.0.0.1`.
- Solo se abre si Windows tiene el wifi como **red privada**. En una red pública no enciende nada y explica cómo cambiarlo.
- El firewall debe dejar entrar a esos dos puertos. En PowerShell como administrador:

  ```powershell
  New-NetFirewallRule -DisplayName 'Deliveo EC en casa' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000,5173 -Profile Private -RemoteAddress LocalSubnet
  ```

- Va sin HTTPS: úsalo solo en un wifi de confianza. Entrar con Google solo funciona desde `http://localhost:5173`, en la misma computadora.

## Probar un pedido completo

Abre cada cuenta en una ventana de incógnito o un navegador distinto, porque la sesión se comparte entre pestañas.

1. **Cliente:** elige un restaurante abierto, llena el carrito y paga. Con la tarjeta `4111 1111 1111 1111`, cualquier fecha futura y cualquier código, el pago se aprueba.
2. **Restaurante:** el pedido aparece solo, con sonido. Acéptalo con los minutos de preparación y márcalo como listo. Si nadie responde en 10 minutos, se cancela y se devuelve el dinero.
3. **Repartidor:** acepta la entrega, recógela y pide al cliente su PIN de 4 dígitos, que está en el detalle del pedido.
4. **Cliente:** califica el pedido, deja una propina o reporta un problema.
5. **Administrador:** mira la comisión, resuelve reclamos y revisa el efectivo de los repartidores y las liquidaciones.

### Quién recibe qué

Productos por 20,00, envío de 2,50, propina de 1,50 y comisión del 20 %, que se calcula sin IVA:

| | Sin cupón | Cupón 20 % de la plataforma | Cupón 20 % del restaurante |
| --- | --- | --- | --- |
| **Paga el cliente** | **27,00** | **22,40** | **22,40** |
| Restaurante | 19,00 | 18,40 | 15,20 |
| Repartidor | 4,00 | 4,00 | 4,00 |
| Plataforma | 4,00 | 0,00 | 3,20 |

El cálculo está solo en `backend/ms3-pedidos/src/servicios/precios.js`. Cada pedido guarda sus montos, y la base no acepta uno cuyo reparto no sume el total.

## Actualizar una instalación anterior

Si ya tenías la versión de un solo restaurante, respalda las bases con `pg_dump`, apaga los servicios, baja el código nuevo y ejecuta:

```powershell
node base-de-datos/actualizar-sesion-5.js
```

Conserva pedidos, cuentas y pagos. Compara cada fila antes de guardar y, si algo cambió de más, no guarda nada.

## Opcional

- **Enviar correos de verdad.** Por defecto se guardan en `backend/*/correos-locales/` y no se envían. Para enviarlos, pon en los `.env` de `ms1-autenticacion` y `ms3-pedidos`: `MAIL_MODE=gmail`, `GMAIL_USER` y `GMAIL_APP_PASSWORD`, que es una [contraseña de aplicación](https://myaccount.google.com/apppasswords), no la de la cuenta.
- **Entrar con Google.** Crea unas credenciales OAuth en [Google Cloud](https://console.cloud.google.com/apis/credentials), autoriza `http://localhost:3000/api/auth/google/callback` y pon `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en el `.env` de `ms1-autenticacion`. Sin ellas, el resto funciona igual.

Después de cambiar un `.env`, reinicia ese servicio.

## Cómo está organizado

Los cinco servicios tienen las mismas carpetas dentro de `src`; el gateway es el único sin base de datos:

| Carpeta | Qué contiene |
| --- | --- |
| `configuracion` | El `.env` y las conexiones |
| `rutas` | Qué dirección llama a qué función |
| `intermediarios` | Comprobaciones previas: sesión, rol y límites |
| `controladores` | Reciben la petición y responden |
| `servicios` | Reglas del negocio y comunicación con otros servicios |

En `frontend/src` hay una carpeta por área (`cuenta`, `menu`, `pago`, `pedidos`, `restaurante`, `administracion` y `repartidor`) con sus páginas, componentes, estilos y llamadas a la API. En `compartido` está lo que usan todas, y no importa nada de ellas.

Reglas para que siga así:

- **Nombres:** en español, en minúsculas, con guiones y sin tildes ni ñ. Los componentes de React van en `MayusculaInicial.jsx`, con su `.css` al lado, y los hooks en `useAlgo.js`, porque React los reconoce así.
- **Un servicio no importa código de otro.** Algunas piezas están copiadas a propósito, como `servicios/interno.js`. Si cambias una copia, cambia todas: la prueba `S13` avisa si no son iguales.

Las tablas y los scripts de las bases están en `base-de-datos`; la guía de calidad y los planes, en `documentos`.

## Pruebas

```powershell
node pruebas/ejecutar.js
```

Crea bases temporales `deliveo_pruebas_*`, las borra al terminar y no toca los datos reales ni envía correos. Una de ellas comprueba que ningún usuario entra a la base de otro, así que necesita haber usado `--accesos` en el paso 2.

Las pruebas `7a` y `7b` intentan entrar con una clave antigua que ya no está en el repositorio. Si no pones `SECRETO_ANTIGUO` en `pruebas/.env`, salen como `SIN PROBAR`.

Para probar la aplicación a mano con cuentas de prueba: `node pruebas/navegador.js`. Con ella encendida, `node pruebas/pantallas.js` abre las 49 pantallas en 1280 y 375 px y avisa de textos con poco contraste, campos sin etiqueta, errores de consola y lo que se salga a lo ancho.

En GitHub, cada cambio pasa por las pruebas, ESLint, la compilación y un arranque completo con Docker. `npm audit` también se ejecuta, pero solo avisa. Está en [.github/workflows/comprobar.yml](.github/workflows/comprobar.yml).
