import 'dart:convert';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// Un servidor de cuentas: cada prueba dice qué responde.
class Servidor {
  final pedidas = <(String, Datos)>[];
  final respuestas = <String, Object? Function(Datos cuerpo)>{};

  Datos? cuerpoDe(String ruta) => pedidas.where((p) => p.$1 == ruta).lastOrNull?.$2;

  Future<http.Response> responder(http.Request r) async {
    final ruta = '${r.method} ${r.url.path.replaceFirst('/api', '')}';
    final cuerpo = r.body.isEmpty ? <String, dynamic>{} : jsonDecode(r.body) as Datos;
    pedidas.add((ruta, cuerpo));
    final datos = respuestas[ruta]?.call(cuerpo);
    if (datos is String) return http.Response.bytes(utf8.encode(jsonEncode({'error': datos})), 400);
    return http.Response.bytes(utf8.encode(jsonEncode(datos ?? <String, dynamic>{})), 200);
  }
}

final sesion = {
  'accessToken': 't',
  'refreshToken': 'r',
  'user': {'id': 'u1', 'name': 'Ana', 'email': 'ana@prueba.test', 'role': 'customer'},
};

void main() {
  late Servidor servidor;
  late Servicios servicios;

  setUp(() => servidor = Servidor());

  Future<void> asentar(WidgetTester t) async {
    for (var i = 0; i < 10; i++) {
      await t.pump(const Duration(milliseconds: 60));
    }
  }

  Future<void> abrir(WidgetTester t, {Widget? pantalla, bool conSesion = false, Almacen? almacen}) async {
    final api = Api(base: 'http://x/api', almacen: almacen ?? AlmacenEnMemoria(), cliente: MockClient(servidor.responder));
    if (conSesion) await api.abrirSesion(sesion);
    servicios = Servicios(api, app: 'cliente');
    t.view
      ..physicalSize = const Size(411, 890)
      ..devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(
      AppDeliveo(
        servicios: servicios,
        titulo: 'Prueba',
        inicio: ListenableBuilder(
          listenable: api,
          builder: (_, _) => api.haySesion ? (pantalla ?? const Scaffold(body: Text('Dentro'))) : const PantallaEntrar(),
        ),
      ),
    );
    await asentar(t);
  }

  Future<void> cerrar(WidgetTester t) async {
    await t.pumpWidget(const SizedBox());
    servicios.enVivo.cerrar();
    quitarAvisos();
    await t.pump(const Duration(minutes: 2));
  }

  Finder campo(String etiqueta) => find.descendant(
    of: find.ancestor(of: find.text(etiqueta), matching: find.byWidgetPredicate((w) => w is Campo || w is CampoCodigo)).first,
    matching: find.byType(EditableText),
  );

  /// Lo que hace Android cuando el navegador abre la dirección de la app.
  Future<void> volverDeGoogle(WidgetTester t, String direccion) async {
    await t.binding.defaultBinaryMessenger.handlePlatformMessage(
      'flutter/navigation',
      const JSONMethodCodec().encodeMethodCall(MethodCall('pushRouteInformation', {'location': direccion, 'state': null})),
      (_) {},
    );
    await asentar(t);
  }

  group('Google', () {
    test('el reto es la huella del secreto, como en el servidor', () {
      // El ejemplo del RFC 7636
      expect(RetoGoogle.de('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk').reto, 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
      final uno = RetoGoogle.nuevo();
      expect(uno.verificador, hasLength(43));
      expect(uno.reto, hasLength(43));
      expect(uno.verificador, isNot(RetoGoogle.nuevo().verificador));
    });

    testWidgets('con el código y el secreto guardado abre la sesión', (t) async {
      servidor.respuestas['POST /auth/google/exchange'] = (_) => sesion;
      final almacen = AlmacenEnMemoria();
      await almacen.guardar('google', 'secreto');
      await abrir(t, almacen: almacen);
      await volverDeGoogle(t, 'ec.deliveo.cliente://google?code=abc');
      expect(servidor.cuerpoDe('POST /auth/google/exchange'), {'code': 'abc', 'verificador': 'secreto'});
      expect(find.text('Dentro'), findsOneWidget);
      await cerrar(t);
    });

    testWidgets('un código que la app no pidió no se canjea', (t) async {
      await abrir(t);
      await volverDeGoogle(t, 'ec.deliveo.cliente://google?code=ajeno');
      expect(servidor.cuerpoDe('POST /auth/google/exchange'), isNull);
      expect(find.textContaining('No se pudo entrar con Google'), findsOneWidget);
      await cerrar(t);
    });

    testWidgets('sin configurar, lo dice', (t) async {
      await abrir(t);
      await volverDeGoogle(t, 'ec.deliveo.cliente://google?error=google_no_configurado');
      expect(find.textContaining('no está configurado'), findsOneWidget);
      await cerrar(t);
    });

    testWidgets('si la cuenta tiene dos pasos, los pide', (t) async {
      servidor.respuestas['POST /auth/google/exchange'] = (_) => {
        'requiresTwoFactor': true,
        'challengeId': 'd1',
        'email': 'a***@prueba.test',
        'twoFactorMethod': 'totp',
      };
      final almacen = AlmacenEnMemoria();
      await almacen.guardar('google', 'secreto');
      await abrir(t, almacen: almacen);
      await volverDeGoogle(t, 'ec.deliveo.cliente://google?code=abc');
      expect(find.textContaining('app de autenticación'), findsOneWidget);
      await cerrar(t);
    });
  });

  testWidgets('dos pasos por correo: código malo, reenviar y entrar', (t) async {
    var intentos = 0;
    servidor.respuestas.addAll({
      'POST /auth/login': (_) => {'requiresTwoFactor': true, 'challengeId': 'd1', 'email': 'a***@prueba.test', 'twoFactorMethod': 'email'},
      'POST /auth/2fa/verify': (c) => ++intentos == 1 ? 'Código inválido o expirado' : sesion,
      'POST /auth/2fa/generate': (_) => {'success': true},
    });
    await abrir(t);
    await t.enterText(campo('Correo electrónico'), 'ana@prueba.test');
    await t.enterText(campo('Contraseña'), 'x');
    await t.tap(find.text('Entrar'));
    await asentar(t);
    expect(find.textContaining('a***@prueba.test'), findsOneWidget);
    await t.enterText(find.byType(EditableText).last, '111111');
    await t.pump();
    await t.tap(find.text('Verificar código'));
    await asentar(t);
    expect(find.text('Código inválido o expirado'), findsOneWidget);

    expect(find.textContaining('Reenviar código en'), findsOneWidget);
    for (var i = 0; i < 61; i++) {
      await t.pump(const Duration(seconds: 1));
    }
    await t.tap(find.text('Reenviar código'));
    await asentar(t);
    expect(find.textContaining('Te enviamos otro código'), findsOneWidget);
    await t.enterText(find.byType(EditableText).last, '222222');
    await t.pump();
    await t.tap(find.text('Verificar código'));
    await asentar(t);
    expect(find.text('Dentro'), findsOneWidget, reason: 'al entrar se cierra lo que quedaba encima');
    await cerrar(t);
  });

  testWidgets('recuperar la contraseña lleva el correo ya escrito', (t) async {
    await abrir(t);
    await t.enterText(campo('Correo electrónico'), 'ana@prueba.test');
    await t.tap(find.text('¿Olvidaste tu contraseña?'));
    await asentar(t);
    await t.tap(find.text('Enviar enlace'));
    await asentar(t);
    expect(servidor.cuerpoDe('POST /auth/password-reset/request'), {'email': 'ana@prueba.test'});
    expect(find.text('Revisa tu correo'), findsOneWidget);
    await cerrar(t);
  });

  testWidgets('direcciones: vacía, falta un dato, se guarda y se elimina preguntando', (t) async {
    final guardadas = <Datos>[];
    servidor.respuestas.addAll({
      'GET /addresses': (_) => {'addresses': guardadas},
      'POST /addresses': (c) {
        guardadas.add({...c, 'id': 'a1'});
        return {'success': true};
      },
      'DELETE /addresses/a1': (_) {
        guardadas.clear();
        return {'success': true};
      },
    });
    await abrir(t, conSesion: true, pantalla: const PantallaDirecciones());
    expect(find.text('Sin direcciones'), findsOneWidget);
    await t.tap(find.text('Nueva dirección'));
    await asentar(t);
    await t.enterText(campo('Calle y número'), 'Av. Nueva 1');
    await t.tap(find.text('Guardar'));
    await asentar(t);
    expect(find.text('Escribe la ciudad'), findsOneWidget);
    expect(guardadas, isEmpty);
    await t.enterText(campo('Ciudad'), 'Quito');
    await t.tap(find.text('Guardar'));
    await asentar(t);
    expect(guardadas.single['street'], 'Av. Nueva 1');
    expect(find.text('Av. Nueva 1'), findsOneWidget);
    await t.tap(find.bySemanticsLabel('Eliminar Av. Nueva 1'));
    await asentar(t);
    expect(guardadas, isNotEmpty);
    await t.tap(find.text('Eliminar'));
    await asentar(t);
    expect(find.text('Sin direcciones'), findsOneWidget);
    await cerrar(t);
  });

  testWidgets('tarjeta: la fecha se escribe sola con la barra y no admite una vencida', (t) async {
    ahora = () => DateTime.utc(2026, 12, 25);
    addTearDown(() => ahora = DateTime.now);
    servidor.respuestas['GET /cards'] = (_) => {'cards': <Object>[]};
    await abrir(t, conSesion: true, pantalla: const PantallaTarjetas());
    await t.tap(find.text('Nueva tarjeta'));
    await asentar(t);
    await t.enterText(campo('Últimos 4 dígitos'), '4242');
    await t.enterText(campo('Nombre del titular'), 'ANA PRUEBA');
    await t.enterText(campo('Fecha de expiración'), '1126');
    await t.tap(find.text('Guardar'));
    await asentar(t);
    expect(find.text('11/26'), findsOneWidget);
    expect(find.textContaining('que no esté vencida'), findsOneWidget);
    await t.enterText(campo('Fecha de expiración'), '1226');
    await t.tap(find.text('Guardar'));
    await asentar(t);
    expect(servidor.cuerpoDe('POST /cards'), {
      'card_type': 'visa',
      'last_four_digits': '4242',
      'cardholder_name': 'ANA PRUEBA',
      'expiry_month': 12,
      'expiry_year': 2026,
      'is_default': false,
    });
    await cerrar(t);
  });

  testWidgets('quitar los dos pasos pide confirmar quién es', (t) async {
    servidor.respuestas.addAll({
      'GET /auth/2fa/status': (_) => {'enabled': true, 'method': 'email', 'codigoDisponible': false, 'tieneContrasena': true},
      'POST /auth/2fa/confirm': (c) => c['password'] == 'bien' ? {'permiso': 'p1'} : 'Contraseña incorrecta',
    });
    await abrir(t, conSesion: true, pantalla: const PantallaAjustesDosPasos());
    await t.tap(find.text('Desactivada'));
    await asentar(t);
    await t.enterText(find.byType(EditableText), 'mal');
    await t.pump();
    await t.tap(find.text('Confirmar'));
    await asentar(t);
    expect(find.text('Contraseña incorrecta'), findsOneWidget);
    expect(servidor.cuerpoDe('POST /auth/2fa/toggle'), isNull);
    await t.enterText(find.byType(EditableText), 'bien');
    await t.pump();
    await t.tap(find.text('Confirmar'));
    await asentar(t);
    expect(servidor.cuerpoDe('POST /auth/2fa/toggle'), {'enabled': false, 'method': 'email', 'permiso': 'p1'});
    await cerrar(t);
  });

  testWidgets('vincular la app: se copia la clave y se confirma con un código', (t) async {
    servidor.respuestas.addAll({
      'GET /auth/2fa/status': (_) => {'enabled': false, 'method': null},
      'POST /auth/totp/setup': (_) => {'secret': 'ABCDEFGH23456789', 'qrCode': 'data:'},
      'POST /auth/totp/enable': (_) => {'success': true},
    });
    await abrir(t, conSesion: true, pantalla: const PantallaAjustesDosPasos());
    await t.tap(find.text('App de autenticación'));
    await asentar(t);
    expect(find.text('ABCD EFGH 2345 6789'), findsOneWidget);
    await t.enterText(find.byType(EditableText), '123456');
    await t.pump();
    await t.tap(find.text('Verificar y activar'));
    await asentar(t);
    expect(servidor.cuerpoDe('POST /auth/totp/enable'), {'code': '123456', 'secret': 'ABCDEFGH23456789'});
    await cerrar(t);
  });

  testWidgets('la sesión vencida vuelve a la entrada y dice por qué', (t) async {
    await abrir(t, conSesion: true);
    await servicios.api.cerrarSesion(motivo: 'Tu sesión venció. Entra de nuevo.');
    await asentar(t);
    expect(find.text('Iniciar sesión'), findsOneWidget);
    expect(find.text('Tu sesión venció. Entra de nuevo.'), findsOneWidget);
    await cerrar(t);
  });
}
