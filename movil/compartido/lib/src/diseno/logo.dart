import 'package:flutter/widgets.dart';

import 'estilo.dart';
import 'icono.dart';

/// La D de Deliveo es el talón de una comanda: el borde picado a la izquierda y un plato servido en el centro.
class Marca extends StatelessWidget {
  const Marca({super.key, this.tamano = 30, this.fondo = Colores.mora});

  final double tamano;
  final Color fondo;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: SizedBox.square(
      dimension: tamano,
      child: CustomPaint(painter: _PintorMarca(fondo)),
    ),
  );
}

class _PintorMarca extends CustomPainter {
  _PintorMarca(this.fondo);

  static final _letra = caminoDe('M4 3h12.5C24 3 29 8.3 29 16s-5 13-12.5 13H4v-3.1a2.2 2.2 0 0 0 0-4.4v-3.3a2.2 2.2 0 0 0 0-4.4v-3.3a2.2 2.2 0 0 0 0-4.4V3Z');
  static final _plato = caminoDe('M12 9.5h4.3c4 0 6.6 2.5 6.6 6.5s-2.6 6.5-6.6 6.5H12v-13Z');

  final Color fondo;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 32);
    canvas.drawPath(_letra, Paint()..color = fondo);
    canvas.drawPath(_plato, Paint()..color = Colores.maracuya);
  }

  @override
  bool shouldRepaint(_PintorMarca antes) => antes.fondo != fondo;
}

class Logo extends StatelessWidget {
  const Logo({super.key, this.tamano = 30, this.color = Colores.tinta});

  final double tamano;
  final Color color;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Deliveo EC',
    excludeSemantics: true,
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Marca(tamano: tamano),
        SizedBox(width: tamano * 0.3),
        Text(
          'Deliveo',
          style: Letra.sansita(tamano * 0.8, peso: FontWeight.w800, color: color),
          textScaler: TextScaler.noScaling,
        ),
        Transform.translate(
          offset: Offset(3, -tamano * 0.16),
          child: Text(
            'EC',
            style: Letra.asap(tamano * 0.38, peso: 700, ancho: 85, color: color),
            textScaler: TextScaler.noScaling,
          ),
        ),
      ],
    ),
  );
}
