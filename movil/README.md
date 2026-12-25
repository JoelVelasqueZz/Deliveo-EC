# Deliveo EC en Android

Apps hechas en Flutter que usan el mismo backend que la web, por el gateway. Lo que se hace en una se ve al momento en la otra.

| Carpeta | Qué es | Identificador |
| --- | --- | --- |
| `cliente` | Deliveo EC, la app para pedir | `ec.deliveo.cliente` |
| `repartidor` | Deliveo Reparto, la app del repartidor | `ec.deliveo.repartidor` |
| `compartido` | Diseño, conexión con la API, avisos en vivo y cuenta. Lo usan las apps | |

## Instalar en un celular

Hace falta [Flutter](https://docs.flutter.dev/get-started/install) 3.44 o posterior, el SDK de Android y los servicios encendidos en la computadora, como explica el [README principal](../README.md).

1. En el celular, abre **Ajustes > Acerca del teléfono** y toca siete veces **Número de compilación**. Luego, en **Opciones para desarrolladores**, activa **Depuración por USB**.
2. Conéctalo con el cable y, desde la carpeta del proyecto, une el celular a tu computadora. Acepta el aviso que sale en el celular y espera a que diga `listo`:

   ```powershell
   node movil/conectar.js
   ```

   **Déjalo abierto mientras uses las apps.** Si desenchufas el celular, lo vuelve a unir solo.

3. En otra terminal, compila e instala la app del cliente, y repite lo mismo en `movil/repartidor`. `adb` está en la carpeta `platform-tools` del SDK de Android:

   ```powershell
   cd movil/cliente
   flutter build apk --release --target-platform android-arm64
   adb install -r build/app/outputs/flutter-apk/app-release.apk
   ```

Las apps llaman a `http://localhost:3000/api` y piden las fotos a `http://localhost:5173`, que `conectar.js` lleva hasta tu computadora por el cable. Así el gateway no se abre a la red wifi, y Google vuelve a la misma dirección que ya usa la web. Para un servidor fijo, compila con `--dart-define=API=https://.../api --dart-define=WEB=https://...`.

Para quitarlas: `adb uninstall ec.deliveo.cliente` y `adb uninstall ec.deliveo.repartidor`.

## Usarlas por el wifi, sin cable

Enciende la computadora con `iniciar-deliveo.bat`, como explica el [README principal](../README.md#usarla-en-el-wifi-de-casa), y compila cada app con la dirección que muestra:

```powershell
flutter build apk --release --target-platform android-arm,android-arm64 --dart-define=SERVIDOR=192.168.1.5
```

El APK sale en `build/app/outputs/flutter-apk/app-release.apk` y se puede pasar a otros celulares. Si la IP cambia no hay que compilar otra vez: la app deja escribir la nueva en la pantalla de entrada, en la cuenta y donde diga «Sin conexión». Con `localhost` vuelve a funcionar por el cable.

Entrar con Google no aparece en este modo: Google solo acepta volver a `localhost` o a un dominio con HTTPS.

## Probar

```powershell
cd movil/compartido
flutter analyze
flutter test
```

Y lo mismo en `movil/repartidor` y `movil/cliente`.

Para usarlas sin tocar tus datos, enciende el entorno de pruebas desde la carpeta del proyecto y apunta ahí el celular o el emulador:

```powershell
node pruebas/navegador.js
node movil/conectar.js --pruebas
```

En el emulador de una computadora, compila con `--target-platform android-x64`: la versión para celulares (`android-arm64`) se cierra al abrirla. Además, `adb` a veces tarda varios segundos en pasar una petición. Si molesta, compila con `--dart-define=API=http://10.0.2.2:5000/api`, que llega a la computadora sin `adb`.

La contraseña de todas las cuentas sale en la terminal. `node pruebas/movil.js` hace de cliente y de restaurante: `listo` deja un pedido por recoger, `pin` dice su PIN y `tomar` hace que otro repartidor se adelante.

## Entrar con Google

La app abre el navegador, y al volver recibe un código de un solo uso en `ec.deliveo.cliente://google` o `ec.deliveo.repartidor://google`. Ese código solo sirve con un secreto que la app guardó antes de salir, así que otra app que lo escuche no puede entrar. Las apps que admite el servidor están en `backend/ms1-autenticacion/src/servicios/apps.js`. No hay que cambiar nada en la consola de Google.

## Lo que falta para publicarlas

- **Avisos con la app cerrada.** Hoy los pedidos nuevos y los cambios de estado llegan con la app abierta. Hace falta un proyecto de Firebase, su `google-services.json` en `android/app`, el paquete `firebase_messaging`, guardar el token de cada celular en `ms1-autenticacion` y enviarlo desde `ms3-pedidos`, donde ya se crean los avisos (`servicios/avisos.js`).
- **Firma de Play Store.** `android/app/build.gradle.kts` firma con la clave de pruebas de Flutter. Para publicar, crea la tuya con `keytool`, guárdala fuera del repositorio y cambia `signingConfig`.
- **Un servidor con HTTPS**, compilado con `--dart-define`.
