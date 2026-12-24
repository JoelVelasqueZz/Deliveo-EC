# Deliveo EC

Pedidos de comida en línea, con cliente, repartidor y administrador. Proyecto académico: los pagos con tarjeta son simulados.

| Parte | Carpeta | Puerto |
| --- | --- | --- |
| Web (React) | `frontend` | 5173 |
| Gateway: la única puerta de entrada a los servicios | `backend/api-gateway` | 3000 |
| Cuentas y sesiones | `backend/auth-service` | 3001 |
| Restaurantes, menú y favoritos | `backend/menu-service` | 3002 |
| Pedidos, direcciones, cupones, avisos y reportes | `backend/order-service` | 3003 |
| Pagos y tarjetas guardadas | `backend/payment-service` | 3004 |

Cada servicio con datos tiene su propia base. Más detalles en [database/README.md](database/README.md).

## Instalación desde cero

Necesitas:

- [Node.js](https://nodejs.org) 22 o posterior
- [PostgreSQL](https://www.postgresql.org/download/) 16 o posterior, encendido, y la contraseña de su usuario `postgres`
- Git

Los comandos son para PowerShell y se ejecutan desde la carpeta del proyecto. Si PowerShell no deja ejecutar `npm`, escribe `npm.cmd`.

### 1. Descargar e instalar las dependencias

```powershell
git clone https://github.com/JoelVelasqueZz/Sistema-Comida-Online.git
cd Sistema-Comida-Online
foreach ($c in 'backend/api-gateway','backend/auth-service','backend/menu-service','backend/order-service','backend/payment-service','frontend') { Push-Location $c; npm install; Pop-Location }
```

### 2. Crear las bases y los `.env`

Abre PowerShell como administrador para este paso:

```powershell
node database/crear-bases.js --accesos
```

Pide la contraseña de `postgres`, que solo usa en ese momento y no guarda. Crea las cuatro bases, un usuario para cada una con una clave aleatoria, y los `.env` de los cinco servicios a partir de sus `.env.example`.

`--accesos` añade unas reglas a `pg_hba.conf` para que cada usuario solo pueda conectarse a su base. Afectan solo a los usuarios de Deliveo y deja al lado una copia del archivo anterior. Si no puede cambiarlo, muestra las líneas para que las añadas tú.

### 3. Poner el menú de ejemplo

```powershell
node database/ejemplo.js
```

Crea "Restaurante principal" con 5 categorías, 17 productos, sus extras y 6 cupones. No incluye cuentas ni pedidos.

### 4. Crear el primer administrador

```powershell
node database/crear-admin.js
```

Pide nombre, correo y contraseña. No hay ninguna cuenta por defecto.

### 5. Encender

Abre una ventana por servicio y otra para la web:

```powershell
foreach ($c in 'api-gateway','auth-service','menu-service','order-service','payment-service') { Start-Process cmd -ArgumentList '/k npm start' -WorkingDirectory backend/$c }
Start-Process cmd -ArgumentList '/k npm run dev' -WorkingDirectory frontend
```

La web queda en <http://localhost:5173>. Los clientes se registran ahí. Para tener un repartidor, registra una cuenta y cámbiale el rol desde el panel de administrador, en Usuarios.

Para apagar todo, cierra esas ventanas.

## Opcional

- **Enviar correos de verdad.** Por defecto se guardan en `backend/*/correos-locales/` y no se envían. Para enviarlos, pon en los `.env` de `auth-service` y `order-service`: `MAIL_MODE=gmail`, `GMAIL_USER` y `GMAIL_APP_PASSWORD`, que es una [contraseña de aplicación](https://myaccount.google.com/apppasswords), no la de la cuenta.
- **Entrar con Google.** Crea unas credenciales OAuth en [Google Cloud](https://console.cloud.google.com/apis/credentials), autoriza `http://localhost:3000/api/auth/google/callback` y pon `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en el `.env` de `auth-service`. Sin ellas, el resto funciona igual.

Después de cambiar un `.env`, reinicia ese servicio.

## Pruebas

```powershell
node pruebas/ejecutar.js
```

Crea bases temporales `deliveo_pruebas_*`, las borra al terminar y no toca los datos reales ni envía correos. Una de ellas comprueba que ningún usuario entra a la base de otro, así que necesita haber usado `--accesos` en el paso 2.

Para probar la aplicación a mano con cuentas de prueba: `node pruebas/navegador.js`.
