import 'package:cliente/datos/pedido.dart';
import 'package:cliente/datos/validar_tarjeta.dart';
import 'package:compartido/compartido.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'apoyo.dart';

void main() {
  testWidgets('el PIN se ve en grande cuando viene en camino, y sigue ahí sin conexión', (t) async {
    final s = Servidor()..pedidos.add(Servidor().pedido('a1', 'delivering'));
    final almacen = AlmacenEnMemoria();
    var tienda = await t.abrir(s, almacen: almacen);
    expect(ve('Va en camino'), findsOneWidget); // la franja de la primera pantalla
    await t.tocar('Va en camino');
    expect(ve('4 8 2 1'), findsOneWidget);
    expect(find.byWidgetPredicate((w) => w is Pulsable && w.etiqueta == 'Llamar a Rafa Reparto'), findsOneWidget);
    await t.cerrar(tienda);
    s.sinRed = true;
    tienda = await t.abrir(s, almacen: almacen);
    await t.tocar('Va en camino');
    expect(ve('4 8 2 1'), findsOneWidget);
    expect(ve('Sin conexión'), findsWidgets);
    await t.cerrar(tienda);
  });

  testWidgets('los cambios llegan solos mientras se mira', (t) async {
    final s = Servidor()..pedidos.add(Servidor().pedido('a1', 'placed'));
    final tienda = await t.abrir(s);
    await t.tocar('Esperando al restaurante');
    s.pedidos.single['status'] = 'preparing';
    s.avisar(s.pedidos.single);
    await t.asentar();
    expect(ve('Lo están preparando'), findsWidgets);
    expect(ve('Cancelar pedido'), findsNothing);
    await t.cerrar(tienda);
  });

  testWidgets('un PIN bloqueado lo dice y se genera otro sin preguntar', (t) async {
    final s = Servidor()..pedidos.add(Servidor().pedido('a1', 'delivering', mas: {'pin_blocked': true}));
    final tienda = await t.abrir(s);
    await t.tocar('Va en camino');
    expect(ve('Se bloqueó'), findsOneWidget);
    await t.pulsar(find.widgetWithText(Boton, 'Generar otro PIN'));
    expect(ve('7 7 3 3'), findsOneWidget);
    await t.cerrar(tienda);
  });

  testWidgets('cancelar pregunta antes, y después se ve qué pasa con el dinero', (t) async {
    final s = Servidor()..pedidos.add(Servidor().pedido('a1', 'placed'));
    final tienda = await t.abrir(s);
    await t.tocar('Esperando al restaurante');
    await t.tocar('Cancelar pedido');
    await t.tocar('No, seguir');
    expect(s.hechas, isEmpty);
    await t.tocar('Cancelar pedido');
    await t.tocar('Sí, cancelar');
    expect(ve('Lo cancelaste tú. Tu dinero se devuelve completo.'), findsOneWidget);
    await t.cerrar(tienda);
  });

  testWidgets('después de recibirlo: reseña, propina y reclamo', (t) async {
    final s = Servidor()
      ..pedidos.add(Servidor().pedido('a1', 'delivered'))
      ..tarjetas.add({
        'id': 't1',
        'card_type': 'visa',
        'last_four_digits': '1111',
        'cardholder_name': 'CARLA',
        'expiry_month': 12,
        'expiry_year': 2090,
        'is_default': true,
      });
    final tienda = await t.abrir(s);
    await t.tocarNombre('Pedidos');
    await t.tocar('La Esquina Naranja');
    await t.tocarNombre('La Esquina Naranja: 4 de 5');
    await t.escribir('Comentario', ' Muy rico ');
    await t.tocar('Publicar');
    expect(s.cuerpos('POST ${_ruta(s)}/review').single, {'restaurant_rating': 4, 'courier_rating': null, 'comment': 'Muy rico', 'products': <Object>[]});
    expect(ve('Tu reseña'), findsOneWidget);

    await t.tocar(RegExp(r'^\$2$'));
    await t.tocar('Dejar \$2.00');
    await t.escribir('Código de seguridad (CVV)', '123');
    await t.tocar('Pagar \$2.00');
    expect(s.cuerpos('POST /payments/tip').single, {'order_id': s.pedidos.single['id'], 'amount': 2.0, 'card_id': 't1'});
    expect(ve('Tu propina de \$2.00'), findsOneWidget);

    await t.tocar('Reportar un problema');
    await t.tocar(RegExp(r'^Enviar$'));
    expect(ve('Cuéntanos qué pasó'), findsOneWidget);
    await t.escribir('Cuéntanos', 'Faltó la salsa');
    expect(ve('Cuéntanos qué pasó'), findsNothing);
    await t.tocar('Vino en mal estado');
    await t.tocar(RegExp(r'^Enviar$'));
    expect(s.cuerpos('POST ${_ruta(s)}/issue').single, {'type': 'quality', 'description': 'Faltó la salsa'});
    expect(ve('En revisión'), findsOneWidget);
    await t.cerrar(tienda);
  });

  testWidgets('pedir de nuevo dice lo que falta y lo que cambió antes de llenar el carrito', (t) async {
    final s = Servidor()
      ..pedidos.add(Servidor().pedido('a1', 'delivered'))
      ..repetir = {
        'items': [
          {
            'id': 'papas',
            'name': 'Papas fritas',
            'price': 3.0,
            'quantity': 2,
            'extras': <Object>[],
            'restaurant_id': 'esquina',
            'restaurant_name': 'La Esquina Naranja',
          },
        ],
        'missing': ['Flan de la casa'],
        'changed': [
          {'name': 'Papas fritas', 'before': 2.5, 'now': 3},
        ],
      };
    final tienda = await t.abrir(s);
    await t.tocarNombre('Pedidos');
    await t.tocar('Pedir de nuevo');
    expect(ve('Flan de la casa'), findsOneWidget);
    expect(ve('antes \$2.50, ahora \$3.00'), findsOneWidget);
    await t.tocar('Llenar el carrito');
    expect(ve('Tu carrito'), findsOneWidget);
    expect(tienda.carrito.unidades, 2);
    await t.cerrar(tienda);
  });

  testWidgets('el cupón de bienvenida sale una vez y queda puesto al pagar', (t) async {
    final s = Servidor()
      ..cupones.add({
        'id': 'c1',
        'code': 'PRIMERA20',
        'name': 'Primera compra',
        'type': 'percentage',
        'value': '20',
        'trigger_type': 'first_purchase',
        'available_today': true,
        'uses_left': 1,
      });
    final almacen = AlmacenEnMemoria();
    var tienda = await t.abrir(s, almacen: almacen);
    await t.asentar(20);
    expect(ve('Tu primer pedido, con descuento'), findsOneWidget);
    await t.tocar('Usarlo');
    await t.agregarPapas();
    await t.tocarNombre('Ver carrito');
    await t.tocar('Ir a pagar');
    await t.asentar();
    expect(ve('Ahorras \$1.20'), findsOneWidget);
    await t.cerrar(tienda);
    tienda = await t.abrir(s, almacen: almacen);
    await t.asentar(20);
    expect(ve('Tu primer pedido, con descuento'), findsNothing);
    await t.cerrar(tienda);
  });

  for (final (nombre, tamano, letra) in [
    ('letra al 200 %', const Size(411, 890), 2.0),
    ('360 de ancho', const Size(360, 640), 1.0),
    ('360 y letra al 200 %', const Size(360, 640), 2.0),
  ]) {
    testWidgets('todo cabe con $nombre', (t) async {
      final s = Servidor()
        ..pedidos.addAll([Servidor().pedido('a1', 'delivering'), Servidor().pedido('b2', 'delivered')])
        ..cupones.add({
          'id': 'c1',
          'code': 'PRIMERA20',
          'name': 'Primera compra',
          'type': 'percentage',
          'value': '20',
          'available_today': true,
          'uses_left': 1,
        });
      final tienda = await t.abrir(s, tamano: tamano, letra: letra);
      await t.tocar('Va en camino');
      await t.tocarNombre('Volver');
      await t.tocarNombre('Promociones');
      await t.tocarNombre('Volver');
      await t.tocar('Comida rápida, 20 min');
      await t.tocarNombre('Agregar Burger');
      await t.tocar('Agregar \$7.50');
      await t.tocarNombre('Ver carrito');
      await t.tocar('Ir a pagar');
      for (final renglon in ['Dirección', 'Cómo te lo entregamos', 'Cuándo', 'Cupón', 'Nota para el restaurante']) {
        await t.tocar(renglon);
        expect(t.takeException(), isNull, reason: renglon);
        await t.tocarNombre(RegExp(r'^Cerrar$'));
      }
      await t.tocar('Cómo pagas');
      await t.tocar(RegExp(r'^Tarjeta$'));
      await t.tocar('Continuar al pago');
      expect(t.takeException(), isNull);
      await t.tocarNombre('Volver');
      await t.tocarNombre('Volver');
      await t.tocarNombre('Volver');
      await t.tocarNombre('Volver');
      await t.tocarNombre('Pedidos');
      await t.tocar(RegExp(r'^\$19\.75$'));
      await t.tocarNombre('La Esquina Naranja: 5 de 5');
      expect(t.takeException(), isNull);
      await t.cerrar(tienda);
    });
  }

  testWidgets('con TalkBack cada acción se entiende y mide al menos 48', (t) async {
    final semantica = t.ensureSemantics();
    final s = Servidor()..pedidos.add(Servidor().pedido('a1', 'delivering'));
    final tienda = await t.abrir(s);
    Future<void> revisar(String donde) async {
      await expectLater(t, meetsGuideline(androidTapTargetGuideline), reason: donde);
      await expectLater(t, meetsGuideline(labeledTapTargetGuideline), reason: donde);
    }

    await revisar('restaurantes');
    await t.tocar('Va en camino');
    expect(find.bySemanticsLabel('PIN 4 8 2 1'), findsOneWidget);
    expect(find.bySemanticsLabel('Estado: En camino, paso 4 de 5'), findsOneWidget);
    await revisar('pedido');
    await t.tocarNombre('Volver');
    await t.tocar('La Esquina Naranja');
    await revisar('restaurante');
    await t.tocarNombre('Agregar Papas');
    await t.tocarNombre('Agregar Papas');
    await t.tocarNombre('Ver carrito');
    await revisar('carrito');
    await t.tocar('Ir a pagar');
    await revisar('pagar');
    semantica.dispose();
    await t.cerrar(tienda);
  });

  test('las tarjetas se validan y se escriben como en la web', () {
    expect(numeroValido('4111 1111 1111 1111'), true);
    expect(numeroValido('4111 1111 1111 1112'), false);
    expect(numeroValido('340000000000009'), true);
    expect(
      [
        for (final n in ['4', '5500', '34', '6011', '2221', '99']) tipoDe(n),
      ],
      ['visa', 'mastercard', 'amex', 'discover', 'mastercard', 'unknown'],
    );
    expect(conEspacios('340000000000009'), '3400 000000 00009');
    expect(conEspacios('4111111111111111'), '4111 1111 1111 1111');
  });

  test('lo que se dice de un pedido depende de cómo va', () {
    Pedido p(String estado, [Map<String, dynamic> mas = const {}]) => Pedido(Servidor().pedido('a1', estado, mas: mas));
    expect(p('pending', {'has_receipt': true, 'payment_method': 'transfer'}).titular, 'Revisando tu pago');
    expect(p('ready', {'fulfillment': 'pickup'}).tocaPin, true);
    expect(p('ready').tocaPin, false);
    expect(p('delivering', {'delivery_pin': null}).conPin, false);
    expect(p('delivered', {'tip_amount': '2'}).puedeDarPropina, false);
    expect(p('delivered', {'fulfillment': 'pickup'}).puedeDarPropina, false);
    expect(p('placed', {'fulfillment': 'pickup'}).avance!.nombres.last, 'Retirado');
    expect(
      p('cancelled', {'cancelled_by': 'restaurant', 'cancel_reason': 'Sin gas.', 'payment_status': 'refunded'}).porQueSeCancelo,
      'Lo canceló el restaurante: Sin gas. Tu dinero se devuelve completo.',
    );
  });

  testWidgets('el aviso de un pago rechazado se va cuando el pedido queda pagado', (t) async {
    final s = Servidor();
    final tienda = await t.abrir(s);
    await t.agregarPapas();
    await t.tocarNombre('Ver carrito');
    await t.tocar('Ir a pagar');
    await t.tocar('Cómo pagas');
    await t.tocar(RegExp(r'^Tarjeta$'));
    await t.tocar('Continuar al pago');
    await t.escribir('Número de tarjeta', '4000000000000002');
    await t.escribir('Nombre del titular', 'CARLA CLIENTE');
    await t.escribir('Vence', '1230');
    await t.escribir('CVV', '123');
    await t.tocar('Pagar \$');
    expect(ve('La tarjeta fue rechazada'), findsOneWidget);
    s.pedidos.single.addAll({'status': 'placed', 'payment_status': 'completed'});
    s.avisar(s.pedidos.single);
    await t.asentar();
    expect(ve('La tarjeta fue rechazada'), findsNothing);
    expect(ve('con tarjeta'), findsNothing);
    await t.cerrar(tienda);
  });
}

String _ruta(Servidor s) => '/orders/${s.pedidos.single['id']}';
