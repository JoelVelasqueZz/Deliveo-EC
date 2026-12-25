import 'package:compartido/compartido.dart';
import 'package:compartido/pruebas.dart';
import 'package:flutter/material.dart' show Switch;
import 'package:flutter_test/flutter_test.dart';

import 'apoyo.dart';

void main() {
  Future<void> latir(WidgetTester t) async {
    await t.pump(const Duration(milliseconds: 200));
    await t.pump(const Duration(milliseconds: 200));
  }

  testWidgets('con el interruptor encendido avisa de los pedidos nuevos solo si está minimizada', (t) async {
    final servidor = Servidor();
    final telefono = TelefonoDePrueba();
    final almacen = AlmacenEnMemoria();
    final s = await t.abrir(servidor, telefono: telefono, almacen: almacen);
    expect(telefono.fijo, isNull);
    await t.tap(find.byType(Switch));
    await t.asentar();
    expect(telefono.fijo?.$1, 'Recibiendo pedidos');

    // Mirando la lista no hace falta
    servidor.pedidos.add(Servidor.pedido('a1'));
    servidor.avisar('available');
    await t.asentar();
    expect(telefono.avisos, isEmpty);

    minimizar();
    servidor.pedidos.add(Servidor.pedido('b2'));
    servidor.avisar('available');
    await latir(t);
    expect([for (final a in telefono.avisos) a.$2], ['Pedido disponible: ganas \$4.00']);
    final carga = telefono.avisos.single.$4;

    // Otra persona lo toma: el aviso se va
    servidor.pedidos.last['courier'] = 'otra';
    servidor.avisar('available');
    await latir(t);
    expect(telefono.avisos, isEmpty);

    volver();
    telefono.tocar!(carga);
    await t.asentar();
    expect(find.textContaining('ya lo lleva otra persona'), findsOneWidget);

    // Queda como estaba al volver a abrir la app
    await t.cerrar(s);
    final otra = await t.abrir(servidor, telefono: telefono, almacen: almacen);
    expect(t.widget<Switch>(find.byType(Switch)).value, true);
    await t.cerrar(otra);
  });

  testWidgets('sin permiso, el interruptor no se enciende y dice dónde darlo', (t) async {
    final telefono = TelefonoDePrueba(permiso: false, acepta: false);
    final s = await t.abrir(Servidor(), telefono: telefono);
    await t.tap(find.byType(Switch));
    await t.asentar();
    expect(t.widget<Switch>(find.byType(Switch)).value, false);
    expect(find.textContaining('Ajustes'), findsOneWidget);
    expect(telefono.fijo, isNull);
    await t.cerrar(s);
  });
}
