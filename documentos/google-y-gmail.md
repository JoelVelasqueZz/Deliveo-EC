# Usar tus credenciales de Google y Gmail

Es opcional: sin ellas funciona todo lo demás. Sirve para la instalación [sin Docker](instalacion-sin-docker.md), en los archivos `.env` que creó el paso 2.

| Para | Archivo | Variable | Ejemplo ficticio |
| --- | --- | --- | --- |
| Entrar con Google | `backend/ms1-autenticacion/.env` | `GOOGLE_CLIENT_ID` | `000000000000-ejemplo.apps.googleusercontent.com` |
| | | `GOOGLE_CLIENT_SECRET` | `el-secreto-que-te-da-google` |
| Enviar correos | `backend/ms1-autenticacion/.env` **y** `backend/ms3-pedidos/.env` | `MAIL_MODE` | `gmail` |
| | | `GMAIL_USER` | `mi-correo@gmail.example` |
| | | `GMAIL_APP_PASSWORD` | `abcdefghijklmnop` |

Esas líneas ya están en cada archivo: ábrelo con un editor de texto y escribe el valor después del `=`, sin comillas ni espacios. Guarda y reinicia los servicios.

> **No subas nunca un `.env`.** Git ya los ignora. Los `.env.example` sí se suben: deja ahí los valores vacíos.

## Entrar con Google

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

## Enviar correos con Gmail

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
