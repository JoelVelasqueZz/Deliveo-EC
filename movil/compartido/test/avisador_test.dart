import 'package:compartido/pruebas.dart';
import 'package:compartido/src/datos/api.dart';
import 'package:compartido/src/datos/avisador.dart';
import 'package:compartido/src/datos/en_vivo.dart';
import 'package:compartido/src/datos/servicios.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'en_vivo_test.dart' show Servidor, pausa, sesion;

Datos nota(int n, {String tipo = 'status_changed', String? pedido, bool leida = false}) => {
  'id': 'n$n',
  'type': tipo,
  'title': 'Aviso $n',
  'message': 'Texto $n',
  'is_read': leida,
  'created_at': DateTime.utc(2026, 12, 25, 12, n).toIso8601String(),
  'related_order_id': pedido ?? 'p$n',
};

/// Como llegan del servidor: la más nueva primero.
Bandeja bandeja(List<Datos> n) => Bandeja.de({'notifications': n.reversed.toList(), 'unread_count': n.length});

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late TelefonoDePrueba telefono;
  late Servidor servidor;
  late EnVivo vivo;
  late Avisador avisador;

  Future<void> montar({bool permiso = true}) async {
    telefono = TelefonoDePrueba(permiso: permiso);
    servidor = Servidor();
    final api = await sesion();
    vivo = EnVivo(api, cliente: servidor.cliente, primeraEspera: const Duration(milliseconds: 10));
    avisador = Avisador(api, vivo, telefono);
    await avisador.empezar();
  }

  List<String> titulos() => [for (final a in telefono.avisos) a.$2];

  test('avisa de lo nuevo una sola vez, y nunca de lo que ya estaba', () async {
    await montar();
    avisador.revisar(bandeja([nota(1), nota(2)]));
    expect(titulos(), isEmpty, reason: 'al entrar, esas ya se conocen');
    avisador.revisar(bandeja([nota(1), nota(2), nota(3)]));
    expect(titulos(), ['Aviso 3']);
    telefono.avisos.clear();
    avisador.revisar(bandeja([nota(1), nota(2), nota(3)]));
    expect(titulos(), isEmpty);
  });

  test('la primera notificación de una cuenta nueva también avisa', () async {
    await montar();
    avisador.revisar(bandeja([]));
    avisador.revisar(bandeja([nota(1)]));
    expect(titulos(), ['Aviso 1']);
  });

  test('de un mismo pedido queda solo la última', () async {
    await montar();
    avisador.revisar(bandeja([]));
    avisador.revisar(bandeja([nota(1, pedido: 'p'), nota(2, pedido: 'p')]));
    expect(titulos(), ['Aviso 2']);
  });

  test('calla lo leído, lo que hizo la propia persona y el pedido que está mirando', () async {
    await montar();
    avisador.revisar(bandeja([]));
    avisador.aLaVista = 'mirando';
    avisador.revisar(bandeja([nota(1, leida: true), nota(2, tipo: 'order_created'), nota(3, tipo: 'pin_renewed'), nota(4, pedido: 'mirando')]));
    expect(titulos(), isEmpty);
    // Con la app minimizada ya no lo está mirando
    vivo.didChangeAppLifecycleState(AppLifecycleState.paused);
    avisador.revisar(bandeja([nota(5, pedido: 'mirando')]));
    expect(titulos(), ['Aviso 5']);
  });

  test('sin permiso no muestra nada ni queda activa, y al darlo empieza', () async {
    await montar(permiso: false);
    avisador
      ..revisar(bandeja([]))
      ..revisar(bandeja([nota(1)]))
      ..seguir('Tu pedido', 'En camino');
    await pausa();
    expect(titulos(), isEmpty);
    expect(telefono.fijo, isNull);
    expect(await avisador.pedirPermiso(), true);
    await pausa();
    expect(telefono.fijo, ('Tu pedido', 'En camino'));
  });

  test('un aviso tocado entrega su notificación', () async {
    await montar();
    avisador.revisar(bandeja([]));
    avisador.revisar(bandeja([nota(1, pedido: 'p9')]));
    telefono.tocar!(telefono.avisos.single.$4);
    expect((avisador.tocada.value?.id, avisador.tocada.value?.pedido), ('n1', 'p9'));
  });

  test('minimizada, sigue conectada solo mientras hace falta', () async {
    await montar();
    vivo.escuchar((_) {});
    await pausa();
    avisador.seguir('Tu pedido', 'En camino');
    await pausa();
    vivo.didChangeAppLifecycleState(AppLifecycleState.paused);
    await servidor.conexiones.last.$2.close();
    await pausa(60);
    expect(servidor.conexiones.length, 2, reason: 'si se corta, vuelve a conectarse');
    avisador.dejar(yaMismo: true);
    await pausa();
    expect(telefono.fijo, isNull);
    await servidor.conexiones.last.$2.close();
    await pausa(60);
    expect(servidor.conexiones.length, 2);
    vivo.cerrar();
  });

  testWidgets('al terminar el pedido espera un momento, por si falta el último aviso', (t) async {
    await montar();
    avisador
      ..seguir('Tu pedido', 'En camino')
      ..dejar();
    await t.pump(const Duration(seconds: 19));
    expect(telefono.fijo, isNotNull);
    await t.pump(const Duration(seconds: 2));
    expect(telefono.fijo, isNull);

    // Otro pedido antes de que se vaya: se queda
    avisador
      ..seguir('Uno', '')
      ..dejar()
      ..seguir('Otro', '');
    await t.pump(const Duration(minutes: 1));
    expect(telefono.fijo, ('Otro', ''));
  });

  test('al cerrar sesión se lleva todo, y la siguiente cuenta empieza de cero', () async {
    await montar();
    avisador
      ..revisar(bandeja([]))
      ..revisar(bandeja([nota(1)]))
      ..seguir('Tu pedido', 'En camino');
    await pausa();
    for (final f in avisador.api.alCerrar) {
      f();
    }
    await pausa();
    expect(titulos(), isEmpty);
    expect(telefono.fijo, isNull);
    avisador.revisar(bandeja([nota(7), nota(8)]));
    expect(titulos(), isEmpty);
  });
}
