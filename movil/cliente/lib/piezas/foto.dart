import 'package:compartido/compartido.dart';
import 'package:flutter/widgets.dart';

/// La foto de un plato o la portada de un local. Sin foto, o si no carga, un dibujo del color de su tipo de comida.
class Foto extends StatelessWidget {
  const Foto(this.imagen, {super.key, required this.nombre, this.tipo = '', this.apagada = false});

  final String? imagen;
  final String nombre;
  final String tipo;

  /// En gris: agotado o cerrado.
  final bool apagada;

  // Casi sin color y más apagada que la página, para que no destaque sobre las que sí se pueden pedir
  static const _gris = ColorFilter.matrix([0.198, 0.365, 0.037, 0, 72, 0.108, 0.455, 0.037, 0, 72, 0.108, 0.365, 0.127, 0, 72, 0, 0, 0, 1, 0]);

  @override
  Widget build(BuildContext context) {
    final src = imagen;
    final dibujo = _Dibujo(nombre, tipo);
    final foto = src == null || src.isEmpty
        ? dibujo
        : LayoutBuilder(
            builder: (context, c) => Image.network(
              src.startsWith('/') ? '${Direcciones.web}$src' : src,
              // Se guarda del tamaño al que se ve: una portada entera ocuparía quince veces más
              cacheWidth: c.maxWidth.isFinite ? (c.maxWidth * MediaQuery.devicePixelRatioOf(context)).round() : null,
              width: double.infinity,
              height: double.infinity,
              fit: BoxFit.cover,
              gaplessPlayback: true,
              errorBuilder: (_, _, _) => dibujo,
              frameBuilder: (context, hijo, cuadro, deInmediato) => ColoredBox(
                color: Colores.desactivado,
                child: deInmediato ? hijo : AnimatedOpacity(opacity: cuadro == null ? 0 : 1, duration: Movimiento.de(context, 180), child: hijo),
              ),
            ),
          );
    // El nombre está escrito al lado: la foto no añade nada para quien no la ve
    return ExcludeSemantics(
      child: apagada ? ColorFiltered(colorFilter: _gris, child: foto) : foto,
    );
  }
}

typedef _Forma = (String camino, int color, {double linea});

String _circulo(num x, num y, num r) => _elipse(x, y, r, r);
String _elipse(num x, num y, num rx, num ry) => 'M${x - rx} ${y}a$rx $ry 0 1 0 ${rx * 2} 0a$rx $ry 0 1 0 ${-rx * 2} 0Z';

/// Los dibujos de frontend/src/compartido/componentes/FotoPlato.jsx: palabras, fondo y formas.
final _dibujos = <(RegExp, int, List<_Forma>)>[
  (
    RegExp('hamburg|burger'),
    0xFFFFE3A3,
    [
      ('M34 52a26 20 0 0 1 52 0z', 0xFFD98A34, linea: 0),
      ('M31 55h58v6H31z', 0xFF6FA35B, linea: 0),
      ('M33 62h54v9H33z', 0xFF6E3421, linea: 0),
      ('M31 61h44l-8 7z', 0xFFFFC02E, linea: 0),
      ('M34 73h52v5a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8z', 0xFFD98A34, linea: 0),
    ],
  ),
  (
    RegExp('pizza|pepperoni|margarita|hawaiana'),
    0xFFF8D9C8,
    [
      (_circulo(60, 60, 29), 0xFFD98A34, linea: 0),
      (_circulo(60, 60, 24), 0xFFFFD169, linea: 0),
      (_circulo(51, 51, 5), 0xFFB5392B, linea: 0),
      (_circulo(69, 54, 5), 0xFFB5392B, linea: 0),
      (_circulo(58, 70, 5), 0xFFB5392B, linea: 0),
      (_circulo(73, 70, 4), 0xFFB5392B, linea: 0),
    ],
  ),
  (
    RegExp('pollo|alita|nugget|wrap'),
    0xFFFFE3A3,
    [('M40 72c-4-16 8-33 26-31 15 2 20 18 12 28-8 10-25 13-38 3z', 0xFFC9772B, linea: 0), ('m45 70-12 12m-1-6 7 7', 0xFFFFF6E5, linea: 7)],
  ),
  (
    RegExp('papa|snack|aros|nacho'),
    0xFFFFE3A3,
    [('M44 36h6v28h-6zM54 32h6v30h-6zM64 34h6v28h-6zM73 39h6v24h-6z', 0xFFF2B233, linea: 0), ('M38 54h44l-5 34H43z', 0xFF6E1538, linea: 0)],
  ),
  (
    // Palabras enteras: "cola" también está en "chocolate" y "te " en "tomate "
    RegExp(r'\bt[eé] |jugo|limonada|gaseosa|\bcola\b|\bagua\b|batido|bebida|smoothie'),
    0xFFDCEBEA,
    [('M44 34h32l-4 54H48z', 0xFFFFFFFF, linea: 0), ('M45.3 50h29.4L72 86H48z', 0xFFE88F3C, linea: 0), ('m64 24-6 40', 0xFF6E1538, linea: 4)],
  ),
  (
    RegExp('caf[eé]|capuchino|chocolate caliente'),
    0xFFEADFD8,
    [
      ('M38 46h40v20a16 16 0 0 1-16 16h-8a16 16 0 0 1-16-16z', 0xFFFFFFFF, linea: 0),
      (_elipse(58, 47, 17, 5), 0xFF7A4A2B, linea: 0),
      ('M78 52h5a7 7 0 0 1 0 14h-5', 0xFFFFFFFF, linea: 5),
    ],
  ),
  (
    RegExp('ceviche|camar|marin|pescado|encebollado|marisc'),
    0xFFDCEBEA,
    [
      ('M32 56h56a28 28 0 0 1-56 0z', 0xFFFFFFFF, linea: 0),
      ('M44 54a9 9 0 1 1 14-3M62 55a8 8 0 1 1 13-3', 0xFFEE8A6B, linea: 6),
      ('M56 40c4-4 9-4 12-2', 0xFF8B3A62, linea: 3),
    ],
  ),
  (
    RegExp('ensalada|bowl|vegetal|verde|saludable|quinoa'),
    0xFFDDEBDD,
    [
      ('M34 54c0-12 10-18 18-14 4-8 18-7 20 1 9-1 15 5 14 13z', 0xFF5E9B57, linea: 0),
      (_circulo(50, 50, 5), 0xFFC8412F, linea: 0),
      (_circulo(70, 49, 5), 0xFFC8412F, linea: 0),
      ('M31 55h58a29 29 0 0 1-58 0z', 0xFFFFFFFF, linea: 0),
    ],
  ),
  (
    RegExp('torta|leches|waffle|postre|helado|brownie|dulce|pastel'),
    0xFFF6DDE6,
    [
      ('m34 60 42-16 10 14v8H34z', 0xFF8C4A2F, linea: 0),
      ('M34 66h52v6H34z', 0xFFFBEFE2, linea: 0),
      ('M34 72h52v11H34z', 0xFF8C4A2F, linea: 0),
      (_circulo(72, 42, 5), 0xFFB5232F, linea: 0),
    ],
  ),
  (
    RegExp('arroz|chaulaf|tallar|wok|rollito|want|asi[aá]tic|sopa|pasta'),
    0xFFFBE0D3,
    [
      ('M34 52c4-12 14-13 18-9 5-7 16-6 18 1 8-3 15 1 16 8z', 0xFFF2C766, linea: 0),
      ('M31 54h58a29 29 0 0 1-58 0z', 0xFF8E2A3E, linea: 0),
      ('M66 46 92 26M71 48l25-17', 0xFF7A4A2B, linea: 3),
    ],
  ),
];
final _plato = <_Forma>[(_circulo(60, 60, 33), 0xFFFFFFFF, linea: 0), (_circulo(60, 60, 22), 0xFFD9CDD3, linea: 2)];

class _Dibujo extends StatelessWidget {
  const _Dibujo(this.nombre, this.tipo);

  final String nombre;
  final String tipo;

  @override
  Widget build(BuildContext context) {
    final hallado = [nombre, tipo].map((t) => _dibujos.where((d) => d.$1.hasMatch(t.toLowerCase())).firstOrNull).nonNulls.firstOrNull;
    return ColoredBox(
      color: Color(hallado?.$2 ?? 0xFFF0E8EC),
      child: CustomPaint(painter: _Pintor(hallado?.$3 ?? _plato), size: Size.infinite),
    );
  }
}

class _Pintor extends CustomPainter {
  _Pintor(this.formas);

  final List<_Forma> formas;
  static final _caminos = <String, Path>{};

  @override
  void paint(Canvas canvas, Size size) {
    final lado = size.shortestSide;
    canvas
      ..translate((size.width - lado) / 2, (size.height - lado) / 2)
      ..scale(lado / 120)
      ..drawOval(Rect.fromCenter(center: const Offset(62, 90), width: 68, height: 8), Paint()..color = const Color(0x1F2A0F1B));
    for (final (camino, color, :linea) in formas) {
      canvas.drawPath(
        _caminos[camino] ??= caminoDe(camino),
        Paint()
          ..color = Color(color)
          ..style = linea > 0 ? PaintingStyle.stroke : PaintingStyle.fill
          ..strokeWidth = linea
          ..strokeCap = StrokeCap.round,
      );
    }
  }

  @override
  bool shouldRepaint(_Pintor antes) => antes.formas != formas;
}
