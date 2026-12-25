import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  for (final ocupada in [true, false]) {
    testWidgets(ocupada ? 'mientras guarda, la hoja no se cierra arrastrándola' : 'libre, se cierra arrastrándola', (t) async {
      await t.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () => abrirHoja<void>(context, (_) => Hoja(titulo: 'Guardar', ocupada: ocupada, child: const SizedBox(height: 200))),
              child: const Text('abrir'),
            ),
          ),
        ),
      );
      await t.tap(find.text('abrir'));
      await t.pumpAndSettle();
      await t.fling(find.text('Guardar'), const Offset(0, 300), 1500);
      await t.pumpAndSettle();
      expect(find.text('Guardar'), ocupada ? findsOneWidget : findsNothing);
    });
  }
}
