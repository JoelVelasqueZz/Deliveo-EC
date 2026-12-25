import 'dart:io';

import 'package:compartido/src/datos/formato.dart';
import 'package:compartido/src/diseno/deslizar.dart';
import 'package:compartido/src/diseno/estilo.dart';
import 'package:compartido/src/diseno/icono.dart';
import 'package:compartido/src/diseno/piezas.dart';
import 'package:compartido/src/diseno/trazos.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('todo texto se lee sobre su fondo: contraste de 4,5 o más', () {
    double contraste(Color a, Color b) {
      final [claro, oscuro] = [a.computeLuminance(), b.computeLuminance()]..sort((x, y) => y.compareTo(x));
      return (claro + .05) / (oscuro + .05);
    }

    for (final (texto, fondo) in const [
      (Colores.gris, Colores.blanco),
      (Colores.gris, Colores.panel),
      (Colores.gris, Colores.desactivado),
      (Colores.mora, Colores.blanco),
      (Colores.mora, Colores.panel),
      (Colores.mora, Colores.moraSuave),
      (Colores.blanco, Colores.mora),
      (Colores.blanco, Colores.rojo),
      (Colores.tinta, Colores.maracuya),
      (Colores.maracuyaTexto, Colores.maracuyaSuave),
      (Colores.hoja, Colores.blanco),
      (Colores.hojaFuerte, Colores.hojaSuave),
      (Colores.rojo, Colores.blanco),
      (Colores.rojo, Colores.panel),
      (Colores.rojoFuerte, Colores.rojoSuave),
      (Colores.bienSobreTinta, Colores.tinta),
    ]) {
      expect(contraste(texto, fondo), greaterThanOrEqualTo(4.5), reason: '$texto sobre $fondo');
    }
  });

  group('Igual que la web', () {
    test('los colores', () {
      final css = File('../../frontend/src/compartido/estilos/sistema-diseno.css').readAsStringSync();
      String web(String nombre) => RegExp('--$nombre: #([0-9a-f]{3,6});').firstMatch(css)!.group(1)!;
      String nuestro(Color c) => c.toARGB32().toRadixString(16).substring(2);
      final pares = {
        'mora': Colores.mora,
        'mora-fuerte': Colores.moraFuerte,
        'mora-suave': Colores.moraSuave,
        'maracuya': Colores.maracuya,
        'maracuya-suave': Colores.maracuyaSuave, //
        'maracuya-texto': Colores.maracuyaTexto, 'hoja': Colores.hoja, 'hoja-fuerte': Colores.hojaFuerte, 'hoja-suave': Colores.hojaSuave, 'rojo': Colores.rojo,
        'rojo-fuerte': Colores.rojoFuerte,
        'rojo-suave': Colores.rojoSuave,
        'tinta': Colores.tinta,
        'gris': Colores.gris,
        'linea': Colores.linea,
        'linea-campo': Colores.lineaCampo,
        'panel': Colores.panel,
      };
      pares.forEach((nombre, color) => expect(nuestro(color), web(nombre), reason: nombre));
    });

    test('los iconos', () {
      final jsx = File('../../frontend/src/compartido/componentes/Icono.jsx').readAsStringSync();
      for (final t in Trazo.values) {
        expect(jsx.contains(t.camino), true, reason: t.name);
        expect(caminoDe(t.camino).getBounds().longestSide, greaterThan(0), reason: t.name);
      }
    });
  });

  group('Formato', () {
    setUp(() => ahora = () => DateTime.utc(2026, 12, 25, 4, 30)); // 24 de diciembre, 23:30 en Ecuador
    tearDown(() => ahora = DateTime.now);

    test('montos que llegan como texto', () {
      expect([dinero('4.5'), dinero(0), dinero(null), dinero('-3.25'), dinero(-0.001)], [r'$4.50', r'$0.00', r'$0.00', r'−$3.25', r'$0.00']);
    });
    test('el día y la hora son los de Ecuador', () {
      expect(diaYHora('2026-12-25T01:05:00.000Z'), 'hoy a las 20:05');
      expect(diaYHora('2026-12-25T15:00:00.000Z'), 'mañana a las 10:00');
      expect(diaYHora('2026-12-31T15:00:00.000Z'), 'jueves, 31 de diciembre a las 10:00');
      expect(fechaYHora('2026-12-25T01:05:00.000Z'), '24 dic 2026, 20:05');
      expect(deDia('2026-12-24'), 'jueves, 24 de diciembre');
      expect(diaYHora(null), '');
    });
    test('hace cuánto', () {
      expect(haceCuanto('2026-12-25T04:29:30Z'), 'Hace un momento');
      expect(haceCuanto('2026-12-25T03:30:00Z'), 'Hace 1 h');
      expect(haceCuanto('2026-12-24T04:30:00Z'), 'Hace 1 día');
    });
  });

  group('Deslizar', () {
    Future<int> montar(WidgetTester t, {bool bien = true, required Future<void> Function() gesto}) async {
      var veces = 0;
      await t.pumpWidget(
        MaterialApp(
          home: Center(
            child: SizedBox(
              width: 340,
              child: Deslizar(
                'Desliza para llevarlo',
                accion: 'Llevar este pedido',
                alCompletar: () async {
                  veces++;
                  return bien;
                },
              ),
            ),
          ),
        ),
      );
      await gesto();
      await t.pumpAndSettle();
      return veces;
    }

    testWidgets('un toque o un arrastre corto no confirman', (t) async {
      final inicio = await montar(t, gesto: () async => t.tap(find.byType(Deslizar)));
      expect(inicio, 0);
      final corto = await montar(t, gesto: () async => t.dragFrom(t.getTopLeft(find.byType(Deslizar)) + const Offset(30, 34), const Offset(120, 0)));
      expect(corto, 0);
    });

    testWidgets('arrastrar desde el medio no confirma', (t) async {
      expect(await montar(t, gesto: () async => t.dragFrom(t.getCenter(find.byType(Deslizar)), const Offset(300, 0))), 0);
    });

    testWidgets('llegar al final confirma una vez', (t) async {
      expect(await montar(t, gesto: () async => t.dragFrom(t.getTopLeft(find.byType(Deslizar)) + const Offset(30, 34), const Offset(300, 0))), 1);
    });

    testWidgets('con TalkBack es un botón que dice lo que hace', (t) async {
      final semantica = t.ensureSemantics();
      final veces = await montar(
        t,
        gesto: () async {
          expect(
            t.getSemantics(find.byType(Deslizar)),
            matchesSemantics(label: 'Llevar este pedido', isButton: true, hasTapAction: true, isEnabled: true, hasEnabledState: true),
          );
          t.semantics.tap(find.semantics.byLabel('Llevar este pedido'));
        },
      );
      expect(veces, 1);
      semantica.dispose();
    });
  });

  test('las iniciales', () {
    expect([Inicial.de('Rita Repartidora'), Inicial.de('ana'), Inicial.de('  '), Inicial.de('José Luis Ñandú')], ['RR', 'A', '?', 'JÑ']);
  });
}
