import 'package:cliente/datos/tienda.dart';
import 'package:compartido/compartido.dart';
import 'package:flutter_test/flutter_test.dart';

import 'apoyo.dart';

/// Llena el carrito y llega a la página de pago.
Future<Tienda> hastaPagar(WidgetTester t, Servidor s) async {
  final tienda = await t.abrir(s);
  await t.agregarPapas();
  await t.tocarNombre('Ver carrito');
  await t.tocar('Ir a pagar');
  return tienda;
}

Future<void> pagarCon(WidgetTester t, String numero) async {
  await t.escribir('Número de tarjeta', numero);
  await t.escribir('Nombre del titular', 'Carla Cliente');
  await t.escribir('Vence', '1230');
  await t.escribir('CVV', '123');
  await t.tocar('Pagar \$');
}

void main() {
  testWidgets('se mira y se arma el carrito sin cuenta; al entrar se sigue pagando donde se quedó', (t) async {
    final s = Servidor();
    final tienda = await t.abrir(s, conSesion: false);
    await t.agregarPapas();
    await t.tocarNombre('Ver carrito, 2 platos de La Esquina Naranja');
    expect(ve('Entra para ver el total'), findsOneWidget);
    expect(s.cuerpos('POST /orders/quote'), isEmpty);
    await t.tocar('Entrar para pedir');
    await t.escribir('Correo electrónico', 'carla@prueba.test');
    await t.escribir('Contraseña', 'bien');
    await t.tocar(RegExp(r'^Entrar$'));
    await t.asentar();
    expect(ve('Confirmar pedido, \$9.40'), findsOneWidget); // 6 + 0.90 + 2.50
    await t.cerrar(tienda);
  });

  testWidgets('un plato con extras se elige antes de agregarlo y su precio los suma', (t) async {
    final s = Servidor();
    final tienda = await t.abrir(s);
    await t.tocar('La Esquina Naranja');
    await t.tocarNombre('Agregar Burger');
    expect(tienda.carrito.vacio, true);
    await t.tocar('Tocino extra');
    await t.tocarNombre('Uno más');
    await t.tocar('Agregar \$17.50');
    expect(tienda.carrito.subtotal, 17.5);
    expect(tienda.carrito.pedido.single, {
      'product_id': 'burger',
      'quantity': 2,
      'extras': ['x1'],
    });
    await t.cerrar(tienda);
  });

  testWidgets('lo de otro restaurante no entra sin preguntar, y el carrito vuelve al abrir la app', (t) async {
    final s = Servidor();
    final almacen = AlmacenEnMemoria();
    final tienda = await t.abrir(s, almacen: almacen);
    await t.agregarPapas(veces: 1);
    await t.tocarNombre('Volver');
    await t.tocar('Palillo Cometa');
    await t.tocarNombre('Agregar Rollitos');
    expect(ve('¿Vaciar tu carrito?'), findsOneWidget);
    await t.tocar('Dejarlo igual');
    expect(tienda.carrito.restaurante!.nombre, 'La Esquina Naranja');
    await t.tocarNombre('Agregar Rollitos');
    await t.tocar('Vaciar y agregar');
    expect(tienda.carrito.restaurante!.nombre, 'Palillo Cometa');
    await t.cerrar(tienda);
    final otra = await t.abrir(s, almacen: almacen);
    expect(otra.carrito.lineas.single.nombre, 'Rollitos primavera');
    await t.cerrar(otra);
  });

  testWidgets('en efectivo: el pedido lleva el total que se vio y termina en su página', (t) async {
    final s = Servidor();
    final tienda = await hastaPagar(t, s);
    await t.tocar(RegExp(r'^\$2$'));
    await t.tocar('Confirmar pedido, \$11.40');
    final cuerpo = s.cuerpos('POST /orders').single;
    expect(cuerpo['expected_total'], 11.4);
    expect(cuerpo['tip'], 2);
    expect(cuerpo['payment_method'], 'cash');
    expect((cuerpo['delivery_address'] as Map)['street'], startsWith('Av. Inventada'));
    expect(cuerpo['delivery_option'], 'hand');
    expect(s.cuerpos('POST /payments').single['payment_method'], 'cash');
    expect(ve('Esperando al restaurante'), findsWidgets);
    expect(tienda.carrito.vacio, true);
    await t.tocarNombre('Volver');
    expect(ve('Tus pedidos'), findsOneWidget);
    await t.cerrar(tienda);
  });

  testWidgets('si la respuesta se pierde al confirmar, repetir no hace otro pedido; si cambia algo, sí es otro', (t) async {
    final s = Servidor()..pierde = 'POST /orders';
    final tienda = await hastaPagar(t, s);
    await t.tocar('Confirmar pedido');
    expect(ve('no se hará dos veces'), findsOneWidget);
    expect(tienda.carrito.vacio, false);
    await t.tocar('Confirmar pedido');
    final [a, b] = s.cuerpos('POST /orders').toList();
    expect(a['request_id'], b['request_id']);
    expect(a['request_id'], matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')));
    expect(s.pedidos, hasLength(1));
    await t.cerrar(tienda);
  });

  testWidgets('cambiar algo después de un corte manda otro identificador', (t) async {
    final s = Servidor()..pierde = 'POST /orders';
    final tienda = await hastaPagar(t, s);
    await t.tocar('Confirmar pedido');
    await t.tocar(RegExp(r'^\$1$'));
    await t.tocar('Confirmar pedido');
    final [a, b] = s.cuerpos('POST /orders').toList();
    expect(a['request_id'], isNot(b['request_id']));
    await t.cerrar(tienda);
  });

  testWidgets('tarjeta rechazada: el pedido queda guardado, se dice, y se paga después; el número nunca sale', (t) async {
    final s = Servidor();
    final tienda = await hastaPagar(t, s);
    await t.tocar('Cómo pagas');
    await t.tocar(RegExp(r'^Tarjeta$'));
    await t.tocar('Continuar al pago');
    await t.tocar('Pagar \$');
    expect(ve('Revisa el número'), findsOneWidget);
    await pagarCon(t, '4000000000000002');
    expect(ve('Tu pedido está guardado'), findsOneWidget);
    expect(s.pedidos, hasLength(1));
    await t.tocar('con tarjeta');
    await pagarCon(t, '4111111111111111');
    expect(ve('Esperando al restaurante'), findsWidgets);
    expect(ve('Tu pedido está guardado'), findsNothing);
    expect(s.pedidos, hasLength(1));
    for (final p in s.cuerpos('POST /payments')) {
      expect(p.keys, isNot(contains('cvv')));
      expect('$p', isNot(contains('4111111111111111')));
    }
    await t.cerrar(tienda);
  });

  testWidgets('dejar en la puerta no admite efectivo, y retirar no lleva dirección ni propina', (t) async {
    final s = Servidor();
    final tienda = await hastaPagar(t, s);
    await t.tocar('Cómo te lo entregamos');
    await t.tocar('Dejar en la puerta');
    expect(ve('no se puede cobrar en efectivo'), findsOneWidget);
    await t.tocar(RegExp(r'^Listo$'));
    expect(ve('Continuar al pago'), findsOneWidget);
    await t.tocar('Lo retiro');
    expect(ve('Propina para el repartidor'), findsNothing);
    await t.tocar('Cómo pagas');
    await t.tocar(RegExp(r'^Efectivo$'));
    await t.tocar('Confirmar pedido, \$6.90');
    final cuerpo = s.cuerpos('POST /orders').single;
    expect(cuerpo['fulfillment'], 'pickup');
    expect(cuerpo.keys, isNot(anyOf(contains('delivery_address'), contains('tip'), contains('delivery_option'))));
    await t.cerrar(tienda);
  });

  testWidgets('con el local cerrado se dice y se puede programar', (t) async {
    final s = Servidor()..abierto = false;
    final tienda = await hastaPagar(t, s);
    expect(ve('está cerrado ahora'), findsOneWidget);
    expect(t.widget<Boton>(find.widgetWithText(Boton, 'Confirmar pedido, \$9.40')).alTocar, isNull);
    await t.tocar('Programar para más tarde');
    await t.tocar('12:30');
    await t.tocar('a las 12:30');
    await t.tocar('Confirmar pedido, \$9.40');
    expect(s.cuerpos('POST /orders').single['scheduled_for'], '2026-12-26T17:30:00.000Z');
    await t.cerrar(tienda);
  });

  testWidgets('si un precio cambió, se avisa y se cobra el nuevo', (t) async {
    final s = Servidor();
    final tienda = await t.abrir(s);
    await t.tocar('La Esquina Naranja');
    await t.tocarNombre('Agregar Burger');
    await t.tocar('Agregar \$7.50');
    s.precioBurger = 8;
    await t.tocarNombre('Ver carrito');
    expect(ve('de \$7.50 a \$8.00'), findsOneWidget);
    expect(ve('Ir a pagar, \$11.70'), findsOneWidget);
    await t.cerrar(tienda);
  });

  testWidgets('un cupón que no sirve dice por qué; el que sirve descuenta', (t) async {
    final s = Servidor()
      ..cupones.add({'id': 'c1', 'code': 'PRIMERA20', 'name': 'Primera compra', 'type': 'percentage', 'value': '20', 'available_today': true, 'uses_left': 1});
    final tienda = await hastaPagar(t, s);
    await t.tocar('Agregar un cupón');
    await t.escribir('Código', 'nada');
    await t.pulsar(find.widgetWithText(Boton, 'Aplicar'));
    expect(ve('Ese cupón no existe'), findsOneWidget);
    await t.escribir('Código', 'primera20');
    expect(ve('Ese cupón no existe'), findsNothing);
    await t.pulsar(find.widgetWithText(Boton, 'Aplicar'));
    expect(ve('Ahorras \$1.20'), findsOneWidget);
    await t.tocar('Confirmar pedido');
    expect(s.cuerpos('POST /orders').single['couponId'], 'c1');
    await t.cerrar(tienda);
  });

  testWidgets('sin direcciones guardadas, confirmar la pide y la guarda', (t) async {
    final s = Servidor()..direcciones.clear();
    final tienda = await hastaPagar(t, s);
    expect(ve('¿A dónde te lo llevamos?'), findsOneWidget);
    await t.tocar('Confirmar pedido');
    await t.escribir('Calle y número', 'Calle Nueva 12');
    await t.escribir('Ciudad', 'Quito');
    await t.tocar('Usar esta dirección');
    expect(s.cuerpos('POST /addresses').single['street'], 'Calle Nueva 12');
    await t.tocar('Confirmar pedido');
    expect((s.cuerpos('POST /orders').single['delivery_address'] as Map)['city'], 'Quito');
    await t.cerrar(tienda);
  });

  testWidgets('sin conexión se dice y se recupera solo al tocar', (t) async {
    final s = Servidor()..sinRed = true;
    final tienda = await t.abrir(s, conSesion: false);
    expect(ve('Sin conexión'), findsOneWidget);
    s.sinRed = false;
    await t.tocar('Intentar de nuevo');
    expect(ve('La Esquina Naranja'), findsOneWidget);
    await t.cerrar(tienda);
  });
}
