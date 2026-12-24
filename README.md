# Deliveo EC

Pedidos de comida en línea, con cliente, repartidor y administrador. Proyecto académico: los pagos con tarjeta son simulados.

| Parte | Carpeta | Puerto |
| --- | --- | --- |
| Web (React) | `frontend` | 5173 |
| Gateway: la única puerta de entrada a los servicios | `backend/ms0-api-gateway` | 3000 |
| Cuentas y sesiones | `backend/ms1-autenticacion` | 3001 |
| Restaurantes, menú y favoritos | `backend/ms2-menu` | 3002 |
| Pedidos, direcciones, cupones, avisos y reportes | `backend/ms3-pedidos` | 3003 |
| Pagos y tarjetas guardadas | `backend/ms4-pagos` | 3004 |

Cada servicio con datos tiene su propia base. Más detalles en [base-de-datos/README.md](base-de-datos/README.md).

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
foreach ($c in 'backend/ms0-api-gateway','backend/ms1-autenticacion','backend/ms2-menu','backend/ms3-pedidos','backend/ms4-pagos','frontend') { Push-Location $c; npm install; Pop-Location }
```

### 2. Crear las bases y los `.env`

Abre PowerShell como administrador para este paso:

```powershell
node base-de-datos/crear-bases.js --accesos
```

Pide la contraseña de `postgres`, que solo usa en ese momento y no guarda. Crea las cuatro bases, un usuario para cada una con una clave aleatoria, y los `.env` de los cinco servicios a partir de sus `.env.example`.

`--accesos` añade unas reglas a `pg_hba.conf` para que cada usuario solo pueda conectarse a su base. Afectan solo a los usuarios de Deliveo y deja al lado una copia del archivo anterior. Si no puede cambiarlo, muestra las líneas para que las añadas tú.

### 3. Poner el menú de ejemplo

```powershell
node base-de-datos/ejemplo.js
```

Crea "Restaurante principal" con 5 categorías, 17 productos, sus extras y 6 cupones. No incluye cuentas ni pedidos.

### 4. Crear el primer administrador

```powershell
node base-de-datos/crear-admin.js
```

Pide nombre, correo y contraseña. No hay ninguna cuenta por defecto.

### 5. Encender

Abre una ventana por servicio y otra para la web:

```powershell
foreach ($c in 'ms0-api-gateway','ms1-autenticacion','ms2-menu','ms3-pedidos','ms4-pagos') { Start-Process cmd -ArgumentList '/k npm start' -WorkingDirectory backend/$c }
Start-Process cmd -ArgumentList '/k npm run dev' -WorkingDirectory frontend
```

La web queda en <http://localhost:5173>. Los clientes se registran ahí. Para tener un repartidor, registra una cuenta y cámbiale el rol desde el panel de administrador, en Usuarios.

Para apagar todo, cierra esas ventanas.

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

En `frontend/src` hay una carpeta por área (`cuenta`, `menu`, `pago`, `pedidos`, `administracion` y `repartidor`) con sus páginas, componentes, estilos y llamadas a la API. En `compartido` está lo que usan todas, y no importa nada de ellas.

Reglas para que siga así:

- **Nombres:** en español, en minúsculas, con guiones y sin tildes ni ñ. Los componentes de React van en `MayusculaInicial.jsx`, con su `.css` al lado, y los hooks en `useAlgo.js`, porque React los reconoce así.
- **Un servicio no importa código de otro.** Algunas piezas están copiadas a propósito, como `servicios/interno.js`. Si cambias una copia, cambia todas: la prueba `S13` avisa si no son iguales.

Las tablas y los scripts de las bases están en `base-de-datos`; la guía de calidad y los planes, en `documentos`.

## Pruebas

```powershell
node pruebas/ejecutar.js
```

Crea bases temporales `deliveo_pruebas_*`, las borra al terminar y no toca los datos reales ni envía correos. Una de ellas comprueba que ningún usuario entra a la base de otro, así que necesita haber usado `--accesos` en el paso 2.

Para probar la aplicación a mano con cuentas de prueba: `node pruebas/navegador.js`.
