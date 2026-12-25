import 'package:compartido/compartido.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:repartidor/pantallas/pin.dart';

import 'apoyo.dart';

Finder ve(Pattern texto) => find.textContaining(texto);

void main() {
  Future<void> marcar(WidgetTester t, String pin) async {
    for (final n in pin.split('')) {
      await t.tap(find.descendant(of: find.byType(HojaPin), matching: find.text(n)).last);
      await t.pump(const Duration(milliseconds: 20));
    }
    await t.tocar('Entregar');
  }

  testWidgets('una entrega en efectivo, de disponible a entregada', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', instrucciones: 'Tocar el timbre 2B'));
    final s = await t.abrir(servidor);
    expect(ve('En línea'), findsOneWidget);
    await t.tocar('Ver y aceptar');
    expect(ve('Cobrar \$35.61 en efectivo'), findsOneWidget);
    await t.deslizar();
    expect(ve('Pide este número en el mostrador'), findsOneWidget);
    await t.deslizar();
    expect(ve('Tocar el timbre 2B'), findsOneWidget);
    expect(ve('Llamar'), findsOneWidget);
    await t.tocar('Entregar con PIN');
    expect(ve('Cobra \$35.61 antes de entregar'), findsOneWidget);
    await marcar(t, servidor.pin);
    expect(ve('Entregado'), findsOneWidget);
    expect(ve('Cobraste \$35.61'), findsOneWidget);
    await t.tocar('Buscar otro pedido');
    expect(ve('No hay pedidos por ahora'), findsOneWidget);
    expect(servidor.hechas.map((h) => h.split('/')[2]), ['accept-order', 'mark-delivering', 'confirm-delivery']);
    await t.cerrar(s);
  });

  testWidgets('en la puerta no pide PIN ni cobra', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', estado: 'delivering', de: 'yo', pago: 'card', entrega: 'door'));
    final s = await t.abrir(servidor);
    expect(ve('Ya pagado (tarjeta). No cobres nada.'), findsOneWidget);
    expect(ve('PIN'), findsNothing);
    await t.deslizar();
    expect(ve('Entregado'), findsOneWidget);
    await t.cerrar(s);
  });

  testWidgets('después de recoger, el tirador de la puerta empieza en su sitio', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', de: 'yo', pago: 'card', entrega: 'door'));
    final s = await t.abrir(servidor);
    double tirador() => t.getCenter(find.descendant(of: find.byType(Deslizar), matching: find.byType(Icono)).first).dx;
    final inicio = tirador();
    await t.deslizar();
    expect(ve('ya lo dejé en la puerta'), findsOneWidget);
    expect(tirador(), inicio);
    await t.cerrar(s);
  });

  testWidgets('un toque o un roce no aceptan', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1'));
    final s = await t.abrir(servidor);
    await t.tocar('Ver y aceptar');
    await t.tap(find.byType(Deslizar));
    await t.asentar();
    final caja = t.getRect(find.byType(Deslizar));
    await t.dragFrom(Offset(caja.left + 30, caja.center.dy), Offset(caja.width * 0.5, 0));
    await t.asentar();
    expect(servidor.hechas, isEmpty);
    await t.cerrar(s);
  });

  testWidgets('si otro lo toma, se explica: al aceptar y mientras se mira', (t) async {
    final servidor = Servidor()..pedidos.addAll([Servidor.pedido('a1'), Servidor.pedido('b2')]);
    final s = await t.abrir(servidor);
    await t.tocar('Ver y aceptar');
    servidor.pedidos.last['courier'] = 'otro';
    await t.deslizar();
    expect(ve('Este pedido ya no está'), findsOneWidget);
    expect(ve('ya fue asignado'), findsOneWidget);
    await t.tocar('Ver otros pedidos');

    await t.tocar('Ver y aceptar');
    servidor.pedidos.first['courier'] = 'otro';
    servidor.avisar('available');
    await t.asentar();
    expect(ve('Este pedido ya no está'), findsOneWidget);
    expect(find.byType(Deslizar), findsNothing);
    await t.cerrar(s);
  });

  // Al que lo acepta el servidor le avisa del pedido; a los demás, de que cambió la lista
  for (final aviso in ['ready', 'available']) {
    testWidgets('si el pedido que se mira ya es suyo, lleva a Entregas en vez de darlo por perdido ($aviso)', (t) async {
      final servidor = Servidor()..pedidos.add(Servidor.pedido('a1'));
      final s = await t.abrir(servidor);
      await t.tocar('Ver y aceptar');
      servidor.pedidos.single['courier'] = 'yo';
      servidor.avisar(aviso);
      await t.asentar();
      expect(ve('Este pedido ya no está'), findsNothing);
      expect(ve('Pide este número en el mostrador'), findsOneWidget);
      await t.cerrar(s);
    });
  }

  testWidgets('se corta al aceptar pero quedó hecho: al volver la red aparece como suyo', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1'));
    final s = await t.abrir(servidor);
    await t.tocar('Ver y aceptar');
    servidor.seVa = true;
    await t.deslizar();
    expect(ve('no sabemos si quedó aceptado'), findsOneWidget);
    servidor.sinRed = false;
    for (var i = 0; i < 9; i++) {
      await t.asentar();
    }
    expect(ve('Pide este número en el mostrador'), findsOneWidget);
    await t.cerrar(s);
  });

  testWidgets('el PIN: dice cuántos intentos quedan, se bloquea y se desbloquea solo', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', estado: 'delivering', de: 'yo'));
    final s = await t.abrir(servidor);
    await t.tocar('Entregar con PIN');
    await marcar(t, '1111');
    expect(ve('Quedan 4 intentos'), findsOneWidget);
    servidor.intentos = 1;
    await marcar(t, '2222');
    expect(find.byType(HojaPin), findsNothing);
    expect(ve('El PIN se bloqueó'), findsOneWidget);
    expect(ve('Entregar con PIN'), findsNothing);
    await t.tocar('Ya generó otro PIN');
    expect(ve('todavía no genera otro PIN'), findsOneWidget);

    servidor
      ..pedidos.single['pin_blocked'] = false
      ..intentos = 5;
    await t.pump(const Duration(seconds: 5));
    await t.asentar();
    expect(ve('Entregar con PIN'), findsOneWidget);
    await t.cerrar(s);
  });

  testWidgets('se corta justo al entregar pero quedó hecho: se da por entregado', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', estado: 'delivering', de: 'yo'));
    final s = await t.abrir(servidor);
    await t.tocar('Entregar con PIN');
    servidor.pierdeRespuesta = true;
    await marcar(t, servidor.pin);
    expect(ve('Entregado'), findsOneWidget);
    expect(servidor.hechas.length, 1);
    await t.cerrar(s);
  });

  testWidgets('se corta y no vuelve: no deja repetir y lo averigua al volver', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', estado: 'delivering', de: 'yo'));
    final s = await t.abrir(servidor);
    await t.tocar('Entregar con PIN');
    servidor.seVa = true;
    await marcar(t, servidor.pin);
    expect(ve('no sabemos si el cambio quedó hecho'), findsOneWidget);
    expect(ve('Entregar con PIN'), findsNothing);
    expect(ve('Sin conexión'), findsOneWidget);
    servidor.sinRed = false;
    await t.tocar('Comprobar ahora');
    expect(ve('Entregado'), findsOneWidget);
    expect(servidor.hechas.length, 1);
    await t.cerrar(s);
  });

  testWidgets('sin red al deslizar: nada quedó hecho y se puede repetir al volver', (t) async {
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', de: 'yo'));
    final s = await t.abrir(servidor);
    servidor.sinRed = true;
    await t.deslizar();
    expect(ve('no sabemos si el cambio quedó hecho'), findsOneWidget);
    servidor.sinRed = false;
    await t.tocar('Comprobar ahora');
    expect(ve('no quedó marcado como recogido'), findsOneWidget);
    await t.deslizar();
    expect(ve('En camino'), findsWidgets);
    await t.cerrar(s);
  });

  testWidgets('abre sin red con la última entrega guardada', (t) async {
    final almacen = AlmacenEnMemoria();
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', estado: 'delivering', de: 'yo'));
    await t.cerrar(await t.abrir(servidor, almacen: almacen));
    servidor.sinRed = true;
    final s = await t.abrir(servidor, almacen: almacen);
    expect(ve('Av. Inventada 742'), findsOneWidget);
    expect(ve('Sin conexión. Ves lo de las'), findsOneWidget);
    await t.cerrar(s);
  });

  testWidgets('el pedido nuevo aparece solo', (t) async {
    final servidor = Servidor();
    final s = await t.abrir(servidor);
    expect(ve('No hay pedidos por ahora'), findsOneWidget);
    servidor.pedidos.add(Servidor.pedido('a1'));
    servidor.avisar('available');
    await t.asentar();
    expect(ve('Ver y aceptar'), findsOneWidget);
    await t.cerrar(s);
  });

  testWidgets('con dos entregas hay lista, y al terminar una sigue la otra', (t) async {
    final servidor = Servidor()
      ..pedidos.addAll([Servidor.pedido('a1', de: 'yo'), Servidor.pedido('b2', estado: 'delivering', de: 'yo', pago: 'card', entrega: 'door')]);
    final s = await t.abrir(servidor);
    // Primero la que va en camino
    expect(t.getTopLeft(find.text('#B2000000')).dy, lessThan(t.getTopLeft(find.text('#A1000000')).dy));
    await t.tap(find.text('#B2000000'));
    await t.asentar();
    await t.deslizar();
    expect(ve('Seguir con la otra entrega'), findsOneWidget);
    await t.tocar('Seguir con la otra entrega');
    expect(ve('Pide este número en el mostrador'), findsOneWidget);
    await t.cerrar(s);
  });

  testWidgets('entrar: datos malos, cuenta de cliente y cuenta de repartidor', (t) async {
    final s = await t.abrir(Servidor(), conSesion: false);
    Future<void> entrar(String correo, String clave) async {
      await t.enterText(find.byType(EditableText).first, correo);
      await t.enterText(find.byType(EditableText).last, clave);
      await t.tocar('Entrar');
    }

    await t.tocar('Entrar');
    expect(ve('Escribe tu correo'), findsOneWidget);
    await entrar('rosa@prueba.test', 'mal');
    expect(ve('Correo o contraseña incorrectos'), findsOneWidget);
    await entrar('cliente@prueba.test', 'bien');
    expect(ve('Esta app es para repartidores'), findsOneWidget);
    await t.tocar('Entrar con otra cuenta');
    await entrar('rosa@prueba.test', 'bien');
    expect(ve('Disponibles'), findsWidgets);
    await t.cerrar(s);
  });

  testWidgets('el servicio caído se explica y se recupera', (t) async {
    final servidor = Servidor()..caido = 503;
    final s = await t.abrir(servidor);
    expect(ve('No se pudieron cargar los pedidos'), findsOneWidget);
    servidor.caido = null;
    await t.tocar('Intentar de nuevo');
    expect(ve('No hay pedidos por ahora'), findsOneWidget);
    await t.cerrar(s);
  });

  // Si algo no cabe, Flutter lanza un error de desborde y la prueba falla
  for (final (nombre, tamano, letra) in [
    ('360 de ancho', const Size(360, 640), 1.0),
    ('letra al 200 %', const Size(411, 890), 2.0),
    ('360 y letra al 200 %', const Size(360, 640), 2.0),
  ]) {
    testWidgets('todo cabe con $nombre', (t) async {
      final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', instrucciones: 'Tocar el timbre 2B y esperar en la garita del guardia'));
      final s = await t.abrir(servidor, tamano: tamano, letra: letra);
      await t.tocar('Ver y aceptar');
      await t.deslizar();
      await t.deslizar();
      await t.tocar('Entregar con PIN');
      expect(t.getRect(find.widgetWithText(Boton, 'Entregar')).bottom, lessThanOrEqualTo(tamano.height));
      await marcar(t, '1111');
      expect(t.getRect(ve('El PIN no es correcto')).bottom, lessThan(t.getRect(find.bySemanticsLabel('1')).top));
      await marcar(t, servidor.pin);
      expect(ve('Entregado'), findsOneWidget);
      await t.tocar('Buscar otro pedido');
      await t.tap(find.text('Ganancias'));
      await t.asentar();
      await t.drag(find.text('Hoy ganaste'), const Offset(0, -600));
      await t.asentar();
      expect(t.takeException(), isNull);
      await t.cerrar(s);
    });
  }

  testWidgets('con TalkBack cada acción se entiende y mide al menos 48', (t) async {
    final semantica = t.ensureSemantics();
    final servidor = Servidor()..pedidos.add(Servidor.pedido('a1', estado: 'delivering', de: 'yo'));
    final s = await t.abrir(servidor);
    expect(find.bySemanticsLabel('Llamar a Carla Cliente'), findsOneWidget);
    expect(find.bySemanticsLabel('Ver la dirección del cliente en el mapa'), findsOneWidget);
    expect(find.bySemanticsLabel('Entregas, 1'), findsOneWidget);
    await expectLater(t, meetsGuideline(androidTapTargetGuideline));
    await expectLater(t, meetsGuideline(labeledTapTargetGuideline));
    await expectLater(t, meetsGuideline(textContrastGuideline));
    await t.tocar('Entregar con PIN');
    await expectLater(t, meetsGuideline(androidTapTargetGuideline));
    await expectLater(t, meetsGuideline(labeledTapTargetGuideline));
    semantica.dispose();
    await t.cerrar(s);
  });
}
