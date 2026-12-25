import 'dart:async';
import 'dart:convert';

import 'package:compartido/src/datos/almacen.dart';
import 'package:compartido/src/datos/api.dart';
import 'package:compartido/src/datos/cargador.dart';
import 'package:compartido/src/datos/en_vivo.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// Un servidor de avisos: cada conexión se puede escribir y cortar.
class Servidor {
  final conexiones = <(http.BaseRequest, StreamController<List<int>>)>[];
  int estado = 200;

  http.Client cliente() => MockClient.streaming((r, _) async {
    final c = StreamController<List<int>>();
    conexiones.add((r, c));
    if (estado != 200) unawaited(c.close());
    return http.StreamedResponse(c.stream, estado);
  });

  void escribir(String texto) => conexiones.last.$2.add(utf8.encode(texto));
}

Future<Api> sesion({Future<http.Response> Function(http.Request)? responder}) async {
  final api = Api(base: 'http://x/api', almacen: AlmacenEnMemoria(), cliente: MockClient(responder ?? (r) async => http.Response('{}', 200)));
  await api.abrirSesion({
    'accessToken': 't1',
    'refreshToken': 'r1',
    'user': {'id': 'u1', 'role': 'delivery'},
  });
  return api;
}

Future<void> pausa([int ms = 30]) => Future<void>.delayed(Duration(milliseconds: ms));

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('lee los avisos aunque lleguen partidos, y al reconectar pide los que faltan', () async {
    final servidor = Servidor();
    final vivo = EnVivo(await sesion(), cliente: servidor.cliente, primeraEspera: const Duration(milliseconds: 10));
    final eventos = <Evento?>[];
    vivo.escuchar(eventos.add);
    await pausa();
    expect(eventos, [null], reason: 'al conectar conviene pedirlo todo');
    expect(vivo.conectado.value, true);

    servidor.escribir(':\n\nid: 7\ndata: {"type":"deli');
    servidor.escribir('vering","order_id":"p1"}\n\n');
    await pausa();
    expect(eventos.last?.tipo, 'delivering');
    expect(eventos.last?.pedido, 'p1');

    await servidor.conexiones.last.$2.close();
    await pausa(60);
    expect(servidor.conexiones.length, 2);
    expect(servidor.conexiones.last.$1.headers['Last-Event-ID'], '7');
    vivo.cerrar();
  });

  test('con el token vencido, lo renueva y vuelve a conectarse enseguida', () async {
    final servidor = Servidor()..estado = 401;
    final api = await sesion(
      responder: (r) async {
        servidor.estado = 200;
        return http.Response('{"accessToken":"t2"}', 200);
      },
    );
    final vivo = EnVivo(api, cliente: servidor.cliente, primeraEspera: const Duration(seconds: 5));
    vivo.escuchar((_) {});
    await pausa(60);
    expect(servidor.conexiones.last.$1.headers['Authorization'], 'Bearer t2');
    expect(vivo.conectado.value, true);
    vivo.cerrar();
  });

  test('si el servidor calla demasiado, da la conexión por muerta', () async {
    final servidor = Servidor();
    final vivo = EnVivo(await sesion(), cliente: servidor.cliente, primeraEspera: const Duration(milliseconds: 10), silencio: const Duration(milliseconds: 40));
    vivo.escuchar((_) {});
    await pausa(120);
    expect(servidor.conexiones.length, greaterThan(1));
    vivo.cerrar();
  });

  test('al salir de la app se corta y al volver se abre otra vez y se pide todo', () async {
    final servidor = Servidor();
    final vivo = EnVivo(await sesion(), cliente: servidor.cliente);
    final eventos = <Evento?>[];
    vivo.escuchar(eventos.add);
    await pausa();
    vivo.didChangeAppLifecycleState(AppLifecycleState.paused);
    await pausa();
    expect(servidor.conexiones.length, 1);
    vivo.didChangeAppLifecycleState(AppLifecycleState.resumed);
    await pausa();
    expect(servidor.conexiones.length, 2);
    expect(eventos, [null, null]);
    vivo.cerrar();
  });

  group('Cargador', () {
    test('sin conexión enseña la última copia, con su fecha, y solo a su dueño', () async {
      final api = await sesion();
      final uno = Cargador<List<dynamic>>(
        pedir: () async => {
          'lista': [1, 2],
        },
        leer: (d) => d['lista'] as List,
        api: api,
        copia: 'entregas',
      );
      await uno.empezar();
      await pausa();
      uno.dispose();

      final sinRed = Cargador<List<dynamic>>(pedir: () async => throw SinConexion(), leer: (d) => d['lista'] as List, api: api, copia: 'entregas');
      await sinRed.empezar();
      expect(sinRed.datos, [1, 2]);
      expect(sinRed.sinConexion, true);
      expect(sinRed.actualizado, isNotNull);
      sinRed.dispose();

      await api.cambiarUsuario({'id': 'otro'});
      final ajeno = Cargador<List<dynamic>>(pedir: () async => throw SinConexion(), leer: (d) => d['lista'] as List, api: api, copia: 'entregas');
      await ajeno.empezar();
      expect(ajeno.datos, null);
      ajeno.dispose();
    });

    test('una respuesta vieja que llega tarde no pisa a la nueva', () async {
      final esperas = [Completer<Datos>(), Completer<Datos>()];
      var n = 0;
      final c = Cargador<String>(pedir: () => esperas[n++].future, leer: (d) => d['v'] as String);
      final a = c.cargar();
      final b = c.cargar();
      esperas[1].complete({'v': 'nueva'});
      esperas[0].complete({'v': 'vieja'});
      await Future.wait([a, b]);
      expect(c.datos, 'nueva');
      c.dispose();
    });

    test('un fallo conserva los datos que ya se veían', () async {
      var falla = false;
      final c = Cargador<String>(pedir: () async => falla ? throw ErrorApi(503, 'Caído') : {'v': 'bien'}, leer: (d) => d['v'] as String);
      await c.cargar();
      falla = true;
      await c.cargar();
      expect(c.datos, 'bien');
      expect(mensajeDe(c.error!, ''), 'Caído');
      c.dispose();
    });

    testWidgets('sin conexión vuelve a probar sola, y se carga en cuanto vuelve', (t) async {
      var conRed = false;
      final c = Cargador<String>(pedir: () async => conRed ? {'v': 'bien'} : throw SinConexion(), leer: (d) => d['v'] as String);
      await c.empezar();
      expect(c.sinConexion, true);
      conRed = true;
      await t.pump(Cargador.sinRed);
      expect((c.datos, c.error), ('bien', null));
      c.dispose();
    });
  });
}
