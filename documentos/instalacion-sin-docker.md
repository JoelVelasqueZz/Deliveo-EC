# Instalar Deliveo EC sin Docker

Para probar el proyecto basta con [Docker](../README.md#cómo-ejecutarlo-con-docker). Esta instalación hace falta para cambiar el código, usar las apps en un celular o poner tus credenciales.

Para cambiar el código, usar las apps o poner tus credenciales. Los comandos son para PowerShell, en Windows, y se ejecutan desde la carpeta del proyecto. En Mac o Linux es más fácil usar Docker.

**Necesitas:**

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org) 22 o posterior
- [PostgreSQL](https://www.postgresql.org/download/) 16 o posterior, encendido. Guarda la contraseña que elijas al instalarlo: es la del usuario `postgres`.

## 1. Descargar el proyecto e instalar las dependencias

```powershell
git clone https://github.com/JoelVelasqueZz/Deliveo-EC.git
cd Deliveo-EC
foreach ($c in 'backend/ms0-api-gateway','backend/ms1-autenticacion','backend/ms2-menu','backend/ms3-pedidos','backend/ms4-pagos','frontend') { Push-Location $c; npm ci; Pop-Location }
```

Si PowerShell dice que la ejecución de scripts está deshabilitada, escribe `npm.cmd` en lugar de `npm`.

## 2. Crear las bases y los archivos `.env`

Abre PowerShell **como administrador**, entra en la carpeta del proyecto y ejecuta:

```powershell
node base-de-datos/crear-bases.js --accesos
```

Pregunta el servidor, el puerto y el usuario: pulsa Enter en los tres para aceptar lo que propone. Después pide la contraseña de `postgres`, que no guarda.

Al terminar habrá creado las cuatro bases, un usuario para cada una y el archivo `.env` de los cinco servicios, con claves aleatorias. **No tienes que escribir ninguna clave a mano.**

`--accesos` añade unas reglas a `pg_hba.conf` para que cada usuario solo pueda entrar a su base. Afectan solo a los usuarios de Deliveo, y al lado queda una copia del archivo anterior.

## 3. Poner los restaurantes de ejemplo

```powershell
node base-de-datos/ejemplo.js
```

Crea cinco restaurantes con horario, menú, extras y cupones. Dos abren las 24 horas, para que siempre haya dónde pedir.

## 4. Crear las cuentas y la actividad

```powershell
node base-de-datos/demo.js
```

Crea las [cuentas para probar](../README.md#cuentas-para-probar) y tres meses de actividad. La contraseña es distinta en cada instalación: queda en el archivo `cuentas-demo.txt`, en la carpeta del proyecto, que Git no sube.

Si prefieres empezar sin datos de ejemplo, salta este paso y crea el administrador con `node base-de-datos/crear-admin.js`.

## 5. Encenderla

```powershell
foreach ($c in 'ms0-api-gateway','ms1-autenticacion','ms2-menu','ms3-pedidos','ms4-pagos') { Start-Process cmd -ArgumentList '/k npm start' -WorkingDirectory backend/$c }
Start-Process cmd -ArgumentList '/k npm run dev' -WorkingDirectory frontend
```

Se abren seis ventanas, una por servicio y otra para la web. Cuando la de la web muestre su dirección, abre <http://localhost:5173>. Para apagar todo, cierra esas ventanas.

**Si algo falla**

- *El paso 2 solo dice `Error:`, sin nada más:* PostgreSQL está apagado. Enciéndelo en Servicios de Windows.
- *El paso 2 dice que falló la autenticación (`password`):* la contraseña de `postgres` no es esa. Repítelo: se puede ejecutar varias veces sin perder nada.
- *`EADDRINUSE`:* ya hay algo usando ese puerto, quizá otra ventana de Deliveo.

## Usarla en el wifi de casa

Con los pasos 1 a 4 hechos, abre `iniciar-deliveo.bat` con doble clic, en lugar del paso 5. Enciende todo y muestra la dirección para entrar desde un celular u otra computadora del mismo wifi. Para apagarla, cierra esa ventana o abre `detener-deliveo.bat`.

- Windows debe tener ese wifi como **red privada**. En una red pública no enciende nada y explica cómo cambiarlo.
- El firewall debe dejar entrar a la web y al gateway, que son los únicos que salen a la red. En PowerShell como administrador:

  ```powershell
  New-NetFirewallRule -DisplayName 'Deliveo EC en casa' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000,5173 -Profile Private -RemoteAddress LocalSubnet
  ```

- Va sin HTTPS: úsala así solo en un wifi de confianza. Entrar con Google solo funciona desde `http://localhost:5173`, en la misma computadora.

## Instalar las apps de Android

Con la aplicación encendida sin Docker, sigue los pasos de [movil/README.md](../movil/README.md): explica cómo compilarlas, instalarlas y usarlas por cable o por wifi.

Después puedes [hacer un pedido completo](../README.md#probar-un-pedido-completo) o [usar tus credenciales de Google y Gmail](google-y-gmail.md).
