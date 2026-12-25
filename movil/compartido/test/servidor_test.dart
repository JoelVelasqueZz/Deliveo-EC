import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// La versión para el wifi de casa: la app habla con la computadora cuya dirección se escribe en la entrada.
void main() {
  late Servicios servicios;
  late AlmacenEnMemoria almacen;
  late List<Uri> pedidas;

  setUp(() {
    Direcciones.servidor = '192.168.1.5';
    almacen = AlmacenEnMemoria();
    pedidas = [];
  });
  tearDown(() => Direcciones.servidor = null);

  /// Solo contesta la computadora de la dirección 192.168.1.9.
  Future<http.Response> responder(http.Request r) async {
    pedidas.add(r.url);
    if (r.url.host != '192.168.1.9') throw http.ClientException('sin ruta');
    return http.Response(r.url.path == '/health' ? '{"service":"API Gateway"}' : '{}', 200);
  }

  Future<void> asentar(WidgetTester t) async {
    for (var i = 0; i < 10; i++) {
      await t.pump(const Duration(milliseconds: 60));
    }
  }

  Future<void> abrir(WidgetTester t) async {
    servicios = Servicios(
      Api(base: Direcciones.api, almacen: almacen, cliente: MockClient(responder)),
      app: 'repartidor',
    );
    t.view
      ..physicalSize = const Size(360, 780)
      ..devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(AppDeliveo(servicios: servicios, titulo: 'Prueba', inicio: const PantallaEntrar()));
    await asentar(t);
  }

  Future<void> cerrar(WidgetTester t) async {
    await t.pumpWidget(const SizedBox());
    servicios.enVivo.cerrar();
    quitarAvisos();
    await t.pump(const Duration(minutes: 2));
  }

  Future<void> conectarA(WidgetTester t, String direccion) async {
    await t.enterText(find.byType(EditableText).last, direccion);
    await t.tap(find.text('Conectar'));
    await asentar(t);
  }

  testWidgets('en la entrada se cambia el servidor, y solo se guarda uno que responde', (t) async {
    await abrir(t);
    await t.ensureVisible(find.text('Servidor: 192.168.1.5'));
    await t.tap(find.text('Servidor: 192.168.1.5'));
    await asentar(t);

    await conectarA(t, '192.168.1.300');
    expect(find.textContaining('Escribe la dirección que sale'), findsOneWidget);
    expect(pedidas, isEmpty);

    await conectarA(t, '192.168.1.7');
    expect(find.textContaining('Deliveo no responde en 192.168.1.7'), findsOneWidget);
    expect(almacen.datos, isEmpty);
    expect(servicios.api.base, 'http://192.168.1.5:3000/api');

    // Se puede pegar la dirección de la web entera
    await conectarA(t, ' http://192.168.1.9:5173/ ');
    expect(find.text('Conectar'), findsNothing);
    expect(find.text('Servidor: 192.168.1.9'), findsOneWidget);
    expect(pedidas.last, Uri.parse('http://192.168.1.9:3000/health'));
    expect(servicios.api.base, 'http://192.168.1.9:3000/api');
    expect(Direcciones.web, 'http://192.168.1.9:5173');
    await cerrar(t);
  });

  testWidgets('Google no se ofrece con una dirección de números', (t) async {
    await abrir(t);
    expect(find.text('Continuar con Google'), findsNothing);
    servicios.api.base = 'http://localhost:3000/api';
    await asentar(t);
    expect(find.text('Continuar con Google'), findsOneWidget);
    await cerrar(t);
  });

  testWidgets('con una dirección fija no aparece la opción', (t) async {
    Direcciones.servidor = null;
    await abrir(t);
    expect(find.textContaining('Servidor'), findsNothing);
    await cerrar(t);
  });

  test('la dirección elegida sigue al cerrar sesión y al volver a abrir la app', () async {
    await Direcciones.cambiar(almacen, '192.168.1.9');
    await almacen.guardar('sesion', '{}');
    await almacen.borrarTodo();
    expect(almacen.datos.keys, ['servidor']);
    Direcciones.servidor = '192.168.1.5'; // la que trae el APK
    await Direcciones.recuperar(almacen);
    expect(Direcciones.api, 'http://192.168.1.9:3000/api');
  });

  test('entiende lo que se escribe o se pega', () {
    for (final (texto, sale) in [
      ('192.168.1.5', '192.168.1.5'),
      (' 192.168.1.5 ', '192.168.1.5'),
      ('http://192.168.1.5:5173/orders', '192.168.1.5'),
      ('192.168.1.5:3000', '192.168.1.5'),
      ('MI-PC.local', 'mi-pc.local'),
      ('localhost', 'localhost'),
      ('192.168.1', null),
      ('192.168.1.256', null),
      ('192,168,1,5', null),
      ('', null),
      ('dos palabras', null),
    ]) {
      expect(Direcciones.limpiar(texto), sale, reason: texto);
    }
  });
}
