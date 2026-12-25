import 'package:cliente/pantallas/pedido.dart';
import 'package:compartido/pruebas.dart';
import 'package:flutter_test/flutter_test.dart';

import 'apoyo.dart';

void main() {
  testWidgets('con un pedido en curso sigue activa minimizada, avisa, y al entregarse se apaga sola', (t) async {
    final s = Servidor()..pedidos.add(Servidor().pedido('a1', 'preparing'));
    final telefono = TelefonoDePrueba();
    final tienda = await t.abrir(s, telefono: telefono);
    expect(telefono.fijo?.$1, 'La Esquina Naranja');
    expect(telefono.fijo?.$2, contains('Lo están preparando'));

    minimizar();
    s.pedidos.single['status'] = 'delivered';
    s
      ..avisar(s.pedidos.single)
      ..notificar(s.pedidos.single, 'Pedido entregado', 'Buen provecho');
    // Minimizada no se dibuja nada, pero los datos sí llegan
    await t.pump(const Duration(milliseconds: 200));
    await t.pump(const Duration(milliseconds: 200));
    expect([for (final a in telefono.avisos) a.$2], ['Pedido entregado']);
    expect(telefono.fijo, isNotNull, reason: 'espera un momento, por si falta otro aviso');
    await t.pump(const Duration(seconds: 21));
    expect(telefono.fijo, isNull);

    // Al tocar el aviso se abre ese pedido
    volver();
    telefono.tocar!(telefono.avisos.single.$4);
    await t.asentar();
    expect(find.byType(PantallaPedido), findsOneWidget);
    expect(telefono.avisos, isEmpty, reason: 'ya lo está mirando');
    await t.cerrar(tienda);
  });

  testWidgets('sin pedidos en curso, o con uno programado, no queda activa', (t) async {
    final s = Servidor()
      ..pedidos.addAll([
        Servidor().pedido('a1', 'delivered'),
        Servidor().pedido('b2', 'scheduled', mas: {'scheduled_for': DateTime.now().add(const Duration(days: 2)).toUtc().toIso8601String()}),
      ]);
    final telefono = TelefonoDePrueba();
    final tienda = await t.abrir(s, telefono: telefono);
    expect(telefono.fijo, isNull);
    await t.cerrar(tienda);
  });
}
