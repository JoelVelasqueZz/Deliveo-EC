import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:compartido/compartido.dart';
import 'package:compartido/pruebas.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:repartidor/main.dart';

/// Un servidor que se comporta como ms3-pedidos con los pedidos de un repartidor.
class Servidor {
  final pedidos = <Datos>[];
  final historia = <Datos>[];
  final hechas = <String>[]; // "POST /delivery/accept-order/a1"
  String pin = '4821';
  int intentos = 5;
  bool sinRed = false;

  /// Hace lo que se le pide pero la respuesta no vuelve, una vez.
  bool pierdeRespuesta = false;

  /// Como pierdeRespuesta, y después se va la red.
  bool seVa = false;
  int? caido;
  StreamController<List<int>>? vivo;

  static Datos pedido(
    String id, {
    String estado = 'ready',
    String? de,
    String pago = 'cash',
    String entrega = 'hand',
    String? telefono = '0991234567',
    String? instrucciones,
    bool bloqueado = false,
  }) => {
    'id': '$id${'0' * (8 - id.length)}-0000-4000-8000-000000000000',
    'status': estado,
    'courier': de,
    'restaurant_name': 'La Esquina Naranja',
    'restaurant_address': 'Av. de Ejemplo 100 y Calle Primera, Guayaquil',
    'street': 'Av. Inventada 742, edificio Los Ceibos, piso 3',
    'city': 'Guayaquil',
    'reference': 'Frente al parque',
    'delivery_option': entrega,
    'delivery_instructions': instrucciones,
    'payment_method': pago,
    'total': '35.61',
    'courier_fee': '2.50',
    'tip_amount': '1.50',
    'earnings': '4.00',
    'collect_amount': pago == 'cash' ? '35.61' : null,
    'needs_pin': entrega != 'door',
    'pin_blocked': bloqueado,
    'minutes_waiting': '3.4',
    'customer_name': 'Carla Cliente',
    'customer_phone': telefono,
  };

  http.Response _json(Object datos, [int estado = 200]) =>
      http.Response.bytes(utf8.encode(jsonEncode(datos)), estado, headers: {'content-type': 'application/json'});

  Future<http.StreamedResponse> responder(http.BaseRequest r, http.ByteStream cuerpo) async {
    if (sinRed) throw http.ClientException('sin red');
    final ruta = r.url.path.replaceFirst('/api', '');
    if (ruta == '/live') {
      final c = vivo = StreamController<List<int>>();
      return http.StreamedResponse(c.stream, 200);
    }
    if (caido != null) return _envuelta(_json({'error': 'El servicio no responde'}, caido!));
    final texto = await cuerpo.bytesToString();
    final respuesta = _atender(r.method, ruta, texto.isEmpty ? {} : jsonDecode(texto) as Datos);
    if (r.method != 'GET' && (pierdeRespuesta || seVa)) {
      sinRed = seVa;
      pierdeRespuesta = seVa = false;
      throw http.ClientException('se cortó');
    }
    return _envuelta(respuesta);
  }

  http.StreamedResponse _envuelta(http.Response r) => http.StreamedResponse(Stream.value(r.bodyBytes), r.statusCode, headers: r.headers);

  http.Response _atender(String metodo, String ruta, Datos cuerpo) {
    if (metodo != 'GET') hechas.add('$metodo $ruta');
    final id = ruta.split('/').last;
    final p = pedidos.where((x) => x['id'] == id).firstOrNull;
    switch (ruta.split('/').take(3).join('/')) {
      case '/delivery/available-orders':
        return _json({'orders': pedidos.where((x) => x['courier'] == null).toList()});
      case '/delivery/my-deliveries':
        return _json({'deliveries': pedidos.where((x) => x['courier'] == 'yo').toList()});
      case '/delivery/history':
        return _json({'history': historia});
      case '/delivery/accept-order':
        if (p == null || p['courier'] != null) return _json({'error': 'Pedido no disponible o ya fue asignado'}, 400);
        p['courier'] = 'yo';
        return _json({'success': true});
      case '/delivery/mark-delivering':
        p!['status'] = 'delivering';
        return _json({'success': true});
      case '/delivery/confirm-delivery':
        if (p!['needs_pin'] == true && cuerpo['pin'] != pin) {
          intentos--;
          if (intentos <= 0) p['pin_blocked'] = true;
          return _json({
            'error': intentos > 0
                ? 'El PIN no es correcto. Quedan $intentos intentos'
                : 'Se agotaron los intentos. El cliente puede generar otro PIN desde su pedido',
          }, 400);
        }
        pedidos.remove(p);
        historia.add({...p, 'status': 'delivered'});
        return _json({'success': true});
      case '/delivery/earnings':
        return _json({
          'earnings': {'today': '4.00', 'week': '38.50', 'total': '412.25', 'fees': '300.00', 'tips': '112.25', 'deliveries': 120},
          'days': [
            {'date': '2026-12-24', 'deliveries': 6, 'fees': '15.00', 'tips': '4.50'},
          ],
          'cash': {
            'owed': '31.61',
            'orders': [
              {
                'id': 'aaaaaaaa-1',
                'restaurant_name': 'La Esquina Naranja',
                'delivered_at': '2026-12-24T17:00:00Z',
                'collected': '35.61',
                'kept': '4.00',
                'owed': '31.61',
              },
            ],
          },
          'receipts': [
            {'id': 'r1', 'amount': '52.10', 'orders_count': 2, 'created_at': '2026-12-23T17:00:00Z'},
          ],
          'rating': {'average': 4.75, 'total': 8},
        });
      case '/notifications':
        return _json({'notifications': <Object>[], 'unread_count': 0});
      case '/auth/login':
        return cuerpo['password'] == 'bien'
            ? _json(sesion(cuerpo['email'] == 'cliente@prueba.test' ? 'customer' : 'delivery'))
            : _json({'error': 'Correo o contraseña incorrectos'}, 401);
      case '/auth/logout':
        return _json({'success': true});
    }
    return _json({'error': 'No existe $ruta'}, 404);
  }

  static Datos sesion([String rol = 'delivery']) => {
    'accessToken': 't',
    'refreshToken': 'r',
    'user': {'id': 'yo', 'name': 'Rosa Reparto', 'email': 'rosa@prueba.test', 'phone': '0987654321', 'role': rol, 'created_at': '2026-01-05T12:00:00Z'},
  };

  void avisar(String tipo) => vivo?.add(utf8.encode('id: ${DateTime.now().microsecondsSinceEpoch}\ndata: {"type":"$tipo","order_id":"x"}\n\n'));
}

Future<Servicios> servicios(Servidor servidor, {bool conSesion = true, Almacen? almacen, TelefonoDePrueba? telefono}) async {
  http.Client cliente() => MockClient.streaming(servidor.responder);
  final api = Api(base: 'http://x/api', almacen: almacen ?? AlmacenEnMemoria(), cliente: cliente());
  if (conSesion) await api.abrirSesion(Servidor.sesion());
  final s = Servicios(
    api,
    app: 'repartidor',
    enVivo: EnVivo(api, cliente: cliente),
    telefono: telefono,
  );
  await s.avisador.empezar();
  return s;
}

bool _conLetra = false;

/// Con la letra de verdad, para que lo que no quepa aquí tampoco quepa en el celular.
Future<void> cargarLetra() async {
  if (_conLetra) return;
  _conLetra = true;
  for (final (familia, archivos) in [
    ('Asap', ['asap.ttf']),
    ('Sansita', ['sansita-700.ttf', 'sansita-800.ttf']),
  ]) {
    final cargador = FontLoader('packages/compartido/$familia');
    for (final a in archivos) {
      cargador.addFont(File('../compartido/fuentes/$a').readAsBytes().then((b) => ByteData.sublistView(b)));
    }
    await cargador.load();
  }
}

extension Abrir on WidgetTester {
  Future<Servicios> abrir(
    Servidor servidor, {
    bool conSesion = true,
    Size tamano = const Size(411, 890),
    double letra = 1,
    Almacen? almacen,
    TelefonoDePrueba? telefono,
  }) async {
    await runAsync(cargarLetra);
    view
      ..physicalSize = tamano
      ..devicePixelRatio = 1;
    platformDispatcher.textScaleFactorTestValue = letra;
    addTearDown(view.reset);
    addTearDown(platformDispatcher.clearAllTestValues);
    final s = await servicios(servidor, conSesion: conSesion, almacen: almacen, telefono: telefono);
    await pumpWidget(AppRepartidor(s));
    await asentar();
    return s;
  }

  /// pumpAndSettle no sirve: hay cosas que giran mientras cargan.
  Future<void> asentar() async {
    for (var i = 0; i < 12; i++) {
      await pump(const Duration(milliseconds: 60));
    }
  }

  Future<void> tocar(Pattern texto) async {
    final f = find.textContaining(texto).last;
    await ensureVisible(f);
    await pump(const Duration(milliseconds: 300));
    await tap(f);
    await asentar();
  }

  Future<void> deslizar() async {
    final caja = getRect(find.byType(Deslizar));
    await dragFrom(Offset(caja.left + 30, caja.center.dy), Offset(caja.width, 0));
    await asentar();
  }

  /// Cierra la app y deja correr los relojes que quedaban.
  Future<void> cerrar(Servicios s) async {
    await pumpWidget(const SizedBox());
    s.olvidar();
    s.enVivo.cerrar();
    quitarAvisos();
    await pump(const Duration(minutes: 3));
  }
}
