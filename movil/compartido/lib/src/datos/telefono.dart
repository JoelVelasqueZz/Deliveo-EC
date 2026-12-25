import 'package:flutter/foundation.dart';
import 'package:flutter_foreground_task/flutter_foreground_task.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../diseno/estilo.dart';

/// Lo que Android hace por la app: enseñar avisos y no dormirla al minimizarla.
abstract interface class Telefono {
  /// "alTocar" recibe la carga del aviso tocado, también si con ese toque se abrió la app.
  Future<void> preparar(void Function(String carga) alTocar);
  Future<bool> permitido();
  Future<bool> pedirPermiso();
  Future<void> mostrar({required int id, required String titulo, required String texto, required String carga});
  Future<void> quitar(int id);
  Future<void> quitarTodos();

  /// Pone el aviso fijo que mantiene la app despierta, o le cambia el texto. Falso si Android no lo permite.
  Future<bool> seguir(String titulo, String texto);
  Future<void> dejarDeSeguir();
}

class TelefonoAndroid implements Telefono {
  static const _icono = 'ic_aviso'; // res/drawable de cada app

  final _avisos = FlutterLocalNotificationsPlugin();
  AndroidFlutterLocalNotificationsPlugin? get _android => _avisos.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

  @override
  Future<void> preparar(void Function(String carga) alTocar) async {
    await _avisos.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings(_icono)),
      onDidReceiveNotificationResponse: (r) {
        if (r.payload case final carga?) alTocar(carga);
      },
    );
    final inicio = await _avisos.getNotificationAppLaunchDetails();
    if (inicio?.didNotificationLaunchApp ?? false) {
      if (inicio!.notificationResponse?.payload case final carga?) alTocar(carga);
    }
    FlutterForegroundTask.init(
      androidNotificationOptions: AndroidNotificationOptions(
        channelId: 'en-marcha',
        channelName: 'Mientras la app sigue activa',
        channelDescription: 'El aviso fijo que permite enterarte con la app minimizada',
        onlyAlertOnce: true,
      ),
      iosNotificationOptions: const IOSNotificationOptions(showNotification: false),
      foregroundTaskOptions: ForegroundTaskOptions(
        eventAction: ForegroundTaskEventAction.nothing(),
        allowWifiLock: true,
        // Al cerrar la app se termina: lo dice android:stopWithTask en el manifiesto.
        // El stopWithTask de aquí no sirve: apaga el servicio en cuanto la app deja de verse.
        allowAutoRestart: false,
      ),
    );
  }

  @override
  Future<bool> permitido() async => await _android?.areNotificationsEnabled() ?? false;
  @override
  Future<bool> pedirPermiso() async => await _android?.requestNotificationsPermission() ?? false;

  @override
  Future<void> mostrar({required int id, required String titulo, required String texto, required String carga}) => _avisos.show(
    id: id,
    title: titulo,
    body: texto,
    payload: carga,
    notificationDetails: NotificationDetails(
      android: AndroidNotificationDetails(
        'pedidos',
        'Pedidos',
        channelDescription: 'Cómo va cada pedido',
        importance: Importance.high,
        priority: Priority.high,
        color: Colores.mora,
        styleInformation: BigTextStyleInformation(texto),
        groupKey: 'pedido-$id', // sin esto Android lo junta con el aviso fijo, y al tocarlo solo despliega el grupo
      ),
    ),
  );

  @override
  Future<void> quitar(int id) => _avisos.cancel(id: id);
  @override
  Future<void> quitarTodos() => _avisos.cancelAll();

  @override
  Future<bool> seguir(String titulo, String texto) async {
    const icono = NotificationIcon(metaDataName: 'ec.deliveo.ICONO_AVISO', backgroundColor: Colores.mora);
    final resultado = await FlutterForegroundTask.isRunningService
        ? await FlutterForegroundTask.updateService(notificationTitle: titulo, notificationText: texto, notificationIcon: icono)
        : await FlutterForegroundTask.startService(
            serviceId: 71,
            serviceTypes: [ForegroundServiceTypes.specialUse],
            notificationTitle: titulo,
            notificationText: texto,
            notificationIcon: icono,
          );
    if (resultado case ServiceRequestFailure(:final error)) debugPrint('La app no puede seguir activa: $error');
    return resultado is ServiceRequestSuccess;
  }

  @override
  Future<void> dejarDeSeguir() async {
    if (await FlutterForegroundTask.isRunningService) await FlutterForegroundTask.stopService();
  }
}
