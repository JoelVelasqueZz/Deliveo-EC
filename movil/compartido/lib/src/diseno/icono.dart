import 'package:flutter/widgets.dart';
import 'package:path_parsing/path_parsing.dart';

import 'estilo.dart';
import 'trazos.dart';

/// Un icono es adorno: el texto de al lado dice lo que es. Si va solo, el nombre lo pone quien lo contiene.
class Icono extends StatelessWidget {
  const Icono(this.trazo, {super.key, this.tamano = 22, this.color, this.grosor = 1.75});

  final Trazo trazo;
  final double tamano;
  final Color? color;
  final double grosor;

  @override
  Widget build(BuildContext context) {
    final color = this.color ?? DefaultTextStyle.of(context).style.color ?? Colores.tinta;
    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: tamano,
        child: CustomPaint(painter: _Pintor(trazo, color, grosor)),
      ),
    );
  }
}

class _Pintor extends CustomPainter {
  _Pintor(this.trazo, this.color, this.grosor);

  static final _caminos = <Trazo, Path>{};

  final Trazo trazo;
  final Color color;
  final double grosor;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    final pincel = Paint()..color = color;
    if (!trazo.relleno) {
      pincel
        ..style = PaintingStyle.stroke
        ..strokeWidth = grosor
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
    }
    canvas.drawPath(_caminos[trazo] ??= caminoDe(trazo.camino), pincel);
  }

  @override
  bool shouldRepaint(_Pintor antes) => antes.trazo != trazo || antes.color != color || antes.grosor != grosor;
}

/// Convierte los datos de un `<path>` de SVG.
Path caminoDe(String datos) {
  final camino = Path();
  writeSvgPathDataToPath(datos, _Proxy(camino));
  return camino;
}

class _Proxy extends PathProxy {
  _Proxy(this.camino);

  final Path camino;

  @override
  void close() => camino.close();
  @override
  void cubicTo(double x1, double y1, double x2, double y2, double x3, double y3) => camino.cubicTo(x1, y1, x2, y2, x3, y3);
  @override
  void lineTo(double x, double y) => camino.lineTo(x, y);
  @override
  void moveTo(double x, double y) => camino.moveTo(x, y);
}
