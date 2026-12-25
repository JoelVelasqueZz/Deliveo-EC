import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:compartido/src/datos/almacen.dart';
import 'package:compartido/src/datos/api.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

http.Response json(Object datos, [int estado = 200]) => http.Response.bytes(utf8.encode(jsonEncode(datos)), estado);

Future<Api> conSesion(Future<http.Response> Function(http.Request r) responder, {AlmacenEnMemoria? almacen}) async {
  final api = Api(base: 'http://x/api', almacen: almacen ?? AlmacenEnMemoria(), cliente: MockClient(responder), espera: const Duration(milliseconds: 300));
  await api.abrirSesion({
    'accessToken': 'viejo',
    'refreshToken': 'r1',
    'user': {'id': 'u1', 'name': 'Rita', 'role': 'delivery'},
  });
  return api;
}

void main() {
  test('si el token venció, lo renueva una sola vez aunque fallen varias peticiones, y las repite', () async {
    var renovaciones = 0;
    final api = await conSesion((r) async {
      if (r.url.path.endsWith('refresh-token')) {
        renovaciones++;
        await Future<void>.delayed(const Duration(milliseconds: 20));
        return json({'accessToken': 'nuevo'});
      }
      return r.headers['Authorization'] == 'Bearer nuevo' ? json({'ok': r.url.path}) : json({'error': 'Token inválido'}, 401);
    });
    final rs = await Future.wait([api.get('/a'), api.get('/b'), api.patch('/c')]);
    expect(rs.map((r) => r['ok']), ['/api/a', '/api/b', '/api/c']);
    expect(renovaciones, 1);
  });

  test('si la renovación ya no vale, cierra la sesión, borra lo guardado y dice por qué', () async {
    final almacen = AlmacenEnMemoria({'entregas': 'algo'});
    final api = await conSesion((r) async => json({'error': 'no'}, 401), almacen: almacen);
    await expectLater(api.get('/a'), throwsA(isA<SesionVencida>()));
    expect(api.haySesion, false);
    expect(api.motivoDeCierre, contains('venció'));
    expect(almacen.datos, isEmpty);
  });

  test('tras una pausa abre otra conexión: la anterior el servidor ya la cerró', () async {
    final servidor = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    final puertos = <int>[];
    servidor.listen((r) {
      puertos.add(r.connectionInfo!.remotePort);
      r.response
        ..write('{}')
        ..close();
    });
    final api = Api(base: 'http://127.0.0.1:${servidor.port}', almacen: AlmacenEnMemoria());
    await api.get('/a');
    await api.get('/b');
    await Future<void>.delayed(const Duration(milliseconds: 3300)); // el gateway las cierra a los 5 s
    await api.get('/c');
    await servidor.close(force: true);
    expect(puertos[1], puertos[0]);
    expect(puertos[2], isNot(puertos[0]));
  });

  test('quedarse sin red al renovar no cierra la sesión', () async {
    final api = await conSesion((r) async => r.url.path.endsWith('refresh-token') ? throw const SocketException('sin red') : json({}, 401));
    await expectLater(api.get('/a'), throwsA(isA<SinConexion>()));
    expect(api.haySesion, true);
  });

  test('un servicio caído al renovar no cierra la sesión', () async {
    final api = await conSesion((r) async => r.url.path.endsWith('refresh-token') ? json({'error': 'Servicio no disponible'}, 503) : json({}, 401));
    await expectLater(api.get('/a'), throwsA(isA<ErrorApi>().having((e) => e.estado, 'estado', 503)));
    expect(api.haySesion, true);
  });

  test('al entrar, un 401 es "datos incorrectos" y conserva el mensaje del servidor', () async {
    var renovaciones = 0;
    final api = Api(
      base: 'http://x/api',
      almacen: AlmacenEnMemoria(),
      cliente: MockClient((r) async {
        if (r.url.path.endsWith('refresh-token')) renovaciones++;
        return json({'error': 'Email o contraseña incorrectos'}, 401);
      }),
    );
    await expectLater(
      api.pedir('POST', '/auth/login', cuerpo: const {}, sinSesion: true),
      throwsA(isA<ErrorApi>().having((e) => e.mensaje, 'mensaje', 'Email o contraseña incorrectos')),
    );
    expect(renovaciones, 0);
  });

  test('una respuesta que no llega es falta de conexión', () async {
    final api = await conSesion((r) => Completer<http.Response>().future);
    await expectLater(api.get('/a'), throwsA(isA<SinConexion>()));
  });

  test('la sesión se recupera al abrir la app, y una dañada se ignora', () async {
    final almacen = AlmacenEnMemoria();
    await conSesion((r) async => json({}), almacen: almacen);
    final otra = Api(base: 'http://x/api', almacen: almacen, cliente: MockClient((r) async => json({})));
    await otra.recuperar();
    expect(otra.usuario?.nombre, 'Rita');

    almacen.datos['sesion'] = '{roto';
    final danada = Api(base: 'http://x/api', almacen: almacen, cliente: MockClient((r) async => json({})));
    await danada.recuperar();
    expect(danada.haySesion, false);
  });

  test('cerrar la sesión funciona sin red y avisa al servidor con el token que toca', () async {
    final pedidas = <String>[];
    final api = await conSesion((r) async {
      pedidas.add('${r.url.path} ${r.body}');
      throw const SocketException('sin red');
    });
    await api.cerrarSesion();
    expect(api.haySesion, false);
    expect(api.motivoDeCierre, null);
    expect(pedidas.single, contains('r1'));
  });

  test('una renovación que termina después de cerrar la sesión no la vuelve a abrir', () async {
    final listo = Completer<void>();
    final api = await conSesion((r) async {
      if (r.url.path.endsWith('refresh-token')) {
        await listo.future;
        return json({'accessToken': 'nuevo'});
      }
      return json({}, r.url.path.endsWith('logout') ? 200 : 401);
    });
    final pendiente = expectLater(api.get('/a'), throwsA(isA<SesionVencida>()));
    await Future<void>.delayed(const Duration(milliseconds: 20));
    await api.cerrarSesion();
    listo.complete();
    await pendiente;
    expect(api.haySesion, false);
    expect(api.token, null);
  });
}
