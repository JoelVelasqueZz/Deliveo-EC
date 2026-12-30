# Deliveo EC en Android

Apps hechas en Flutter que usan el mismo backend que la web, por el gateway. Lo que se hace en una se ve al momento en la otra.

| Carpeta | Qué es | Identificador |
| --- | --- | --- |
| `cliente` | Deliveo EC, la app para pedir | `ec.deliveo.cliente` |
| `repartidor` | Deliveo Reparto, la app del repartidor | `ec.deliveo.repartidor` |
| `compartido` | Diseño, conexión con la API, avisos en vivo y cuenta. Lo usan las apps | |

## Instalar en un celular

Hace falta [Flutter](https://docs.flutter.dev/get-started/install) 3.44 o posterior, el SDK de Android y los servicios encendidos en la computadora, como explica [instalarlo sin Docker](../documentos/instalacion-sin-docker.md).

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

Enciende la computadora con `iniciar-deliveo.bat`, como explica el [README principal](../documentos/instalacion-sin-docker.md#usarla-en-el-wifi-de-casa), y compila cada app con la dirección que muestra:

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

## Notificaciones

Cada cambio de un pedido llega como notificación de Android mientras la app está abierta o minimizada, también con la pantalla apagada. Al tocarla se abre ese pedido.

- **Cliente.** Después del primer pedido la app pide permiso para avisar. Mientras hay un pedido en curso se ve un aviso fijo que dice cómo va, y se quita solo cuando termina.
- **Repartidor.** El interruptor **Recibir pedidos con la app minimizada**, en Disponibles, avisa de cada pedido que se puede tomar. Si otro repartidor lo toma antes, su aviso desaparece.

El aviso fijo es un servicio en primer plano: así Android no corta la conexión en vivo con el servidor. Si se cierra la app deslizándola en la lista de recientes, dejan de llegar avisos hasta volver a abrirla. Sin el permiso todo funciona igual, y los avisos quedan en la campana de la app.

El código está en `compartido/lib/src/datos`: `avisador.dart` decide qué se avisa y `telefono.dart` habla con Android.

### Avisos con la app cerrada

No están hechos: hace falta una cuenta de Firebase, que es gratis para esto. Los pasos son:

1. En la [consola de Firebase](https://console.firebase.google.com), crea un proyecto y registra en él dos apps de Android: `ec.deliveo.cliente` y `ec.deliveo.repartidor`.
2. Descarga el `google-services.json` de cada una y guárdalo en `movil/cliente/android/app` y `movil/repartidor/android/app`.
3. Añade el complemento `com.google.gms.google-services`, con la versión que indica la consola, en `android/settings.gradle.kts` (con `apply false`) y en `android/app/build.gradle.kts` de cada app.
4. Ejecuta `flutter pub add firebase_core firebase_messaging` en `movil/compartido`, y llama a `Firebase.initializeApp()` al empezar el `main.dart` de cada app.
5. Al iniciar sesión, pide el token con `FirebaseMessaging.instance.getToken()` y envíalo al servidor. Vuelve a enviarlo cuando avise `onTokenRefresh`, y bórralo al cerrar sesión.
6. En `ms1-autenticacion`, crea una tabla con el token, la cuenta y la app, una ruta para guardarlo y borrarlo, y otra interna que devuelva los de una cuenta.
7. En la consola, en **Configuración del proyecto > Cuentas de servicio**, genera una clave privada. Guárdala fuera del repositorio y pon su ruta en `GOOGLE_APPLICATION_CREDENTIALS`, en el `.env` de `ms3-pedidos`. Quien tenga esa clave puede enviar avisos a tu nombre.
8. Instala `firebase-admin` en `ms3-pedidos`. En `crearNotificacion`, de `src/servicios/avisos.js`, envía el mismo título y texto a los tokens de esa cuenta, con el canal `pedidos` y la notificación en `data`. Si Firebase responde `messaging/registration-token-not-registered`, borra ese token.
9. Los pedidos disponibles no pasan por `crearNotificacion`: envíalos aparte a los repartidores que tengan el interruptor encendido.
10. En `avisador.dart`, abre el pedido al tocar el aviso con `FirebaseMessaging.onMessageOpenedApp` y `getInitialMessage()`. Quita también los avisos y el servicio que hoy pone la app al minimizarse, o cada aviso llegará dos veces.

El servidor solo necesita salida a internet: puede seguir en tu computadora.

## Lo que falta para publicarlas

- **Avisos con la app cerrada**, con los pasos de arriba.
- **Firma de Play Store.** `android/app/build.gradle.kts` firma con la clave de pruebas de Flutter. Para publicar, crea la tuya con `keytool`, guárdala fuera del repositorio y cambia `signingConfig`.
- **Un servidor con HTTPS**, compilado con `--dart-define`.
