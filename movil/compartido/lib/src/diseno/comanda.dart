import 'package:flutter/material.dart';

import 'estilo.dart';
import 'icono.dart';
import 'piezas.dart';
import 'trazos.dart';

/// El color del filo de arriba dice en qué está el pedido.
enum FiloComanda {
  nueva(Colores.maracuya),
  activa(Colores.mora),
  lista(Colores.hoja),
  quieta(Colores.borde);

  const FiloComanda(this.color);
  final Color color;
}

/// El pedido dibujado como una comanda de cocina: filo de color arriba y papel cortado abajo.
/// "talon" es la parte que se corta (el PIN).
class Comanda extends StatelessWidget {
  const Comanda({super.key, this.filo = FiloComanda.quieta, required this.child, this.talon, this.relleno = 18});

  static const pico = 6.0;

  final FiloComanda filo;
  final Widget child;
  final Widget? talon;
  final double relleno;

  @override
  Widget build(BuildContext context) => CustomPaint(
    painter: _Papel(filo.color),
    child: Padding(
      padding: const EdgeInsets.only(top: 5, bottom: pico),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(padding: EdgeInsets.all(relleno), child: child),
          if (talon != null) ...[
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 14),
              child: LineaDeCorte(color: Colores.talon),
            ),
            Padding(padding: EdgeInsets.fromLTRB(relleno, 16, relleno, 16), child: talon),
          ],
        ],
      ),
    ),
  );
}

class _Papel extends CustomPainter {
  _Papel(this.filo);

  final Color filo;

  static Path _camino(Size size) {
    const p = Comanda.pico;
    // Un número entero de picos, para que el último no quede a medias
    final picos = (size.width / (2 * p)).round();
    final paso = size.width / picos;
    final camino = Path()
      ..moveTo(0, 3)
      ..quadraticBezierTo(0, 0, 3, 0)
      ..lineTo(size.width - 3, 0)
      ..quadraticBezierTo(size.width, 0, size.width, 3)
      ..lineTo(size.width, size.height - p);
    for (var i = picos; i > 0; i--) {
      camino
        ..lineTo((i - 0.5) * paso, size.height)
        ..lineTo((i - 1) * paso, size.height - p);
    }
    return camino..close();
  }

  @override
  void paint(Canvas canvas, Size size) {
    final papel = _camino(size);
    canvas
      ..drawPath(
        papel.shift(const Offset(0, 5)),
        Paint()
          ..color = const Color(0x212A0F1B)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
      )
      ..drawPath(papel.shift(const Offset(0, 1)), Paint()..color = Colores.corte)
      ..drawPath(papel, Paint()..color = Colores.blanco)
      ..save()
      ..clipPath(papel)
      ..drawRect(Rect.fromLTWH(0, 0, size.width, 5), Paint()..color = filo)
      ..restore();
  }

  @override
  bool shouldRepaint(_Papel antes) => antes.filo != filo;
}

/// La línea de puntos por donde se corta el papel.
class LineaDeCorte extends StatelessWidget {
  const LineaDeCorte({super.key, this.color = Colores.corte, this.vertical = false});

  final Color color;
  final bool vertical;

  @override
  Widget build(BuildContext context) =>
      CustomPaint(painter: _Guiones(color, vertical), size: vertical ? const Size(2, double.infinity) : const Size(double.infinity, 2));
}

class _Guiones extends CustomPainter {
  _Guiones(this.color, this.vertical);

  final Color color;
  final bool vertical;

  @override
  void paint(Canvas canvas, Size size) {
    final pincel = Paint()
      ..color = color
      ..strokeWidth = 2;
    final largo = vertical ? size.height : size.width;
    for (var x = 0.0; x < largo; x += 9) {
      final fin = (x + 5).clamp(0.0, largo);
      canvas.drawLine(vertical ? Offset(1, x) : Offset(x, 1), vertical ? Offset(1, fin) : Offset(fin, 1), pincel);
    }
  }

  @override
  bool shouldRepaint(_Guiones antes) => antes.color != color;
}

/// "#8B21EC53", estrecho y con cifras iguales.
class NumeroPedido extends StatelessWidget {
  const NumeroPedido(this.numero, {super.key, this.tamano = 24});

  final String numero;
  final double tamano;

  @override
  Widget build(BuildContext context) => Text(numero, semanticsLabel: 'Pedido ${numero.replaceAll('#', '').split('').join(' ')}', style: Letra.cifra(tamano));
}

/// Lo que nadie puede pasar por alto: "sin cebolla", cobrar en efectivo, la hora de un programado.
class Nota extends StatelessWidget {
  const Nota(this.texto, {super.key, this.icono = Trazo.nota, this.grande = false});

  final String texto;
  final Trazo icono;
  final bool grande;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    decoration: const BoxDecoration(color: Colores.maracuyaSuave, borderRadius: Radios.campo),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icono(icono, color: Colores.maracuyaTexto),
        const SizedBox(width: 10),
        Expanded(
          child: Text(texto, style: Letra.asap(grande ? 18 : 16, peso: 600, alto: 1.35, color: Colores.maracuyaTexto)),
        ),
      ],
    ),
  );
}

/// Un dato con su icono, en una línea.
class Dato extends StatelessWidget {
  const Dato(this.icono, this.texto, {super.key, this.color = Colores.tinta});

  final Trazo icono;
  final String texto;
  final Color color;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Icono(icono, color: Colores.gris),
      const SizedBox(width: 10),
      Expanded(
        child: Text(texto, style: Letra.asap(16, color: color)),
      ),
    ],
  );
}

/// Al cambiar de estado, la comanda corre un poco por el riel.
class CorrePorElRiel extends StatefulWidget {
  const CorrePorElRiel({super.key, required this.estado, required this.child, this.alEntrar = false});

  final Object estado;
  final Widget child;

  /// También la primera vez que aparece: para un pedido que acaba de llegar.
  final bool alEntrar;

  @override
  State<CorrePorElRiel> createState() => _CorrePorElRielState();
}

class _CorrePorElRielState extends State<CorrePorElRiel> with SingleTickerProviderStateMixin {
  late final _paso = AnimationController(vsync: this, duration: const Duration(milliseconds: 260), value: 1);

  void _correr() {
    if (Movimiento.quieto(context)) return;
    _paso.forward(from: 0);
  }

  @override
  void initState() {
    super.initState();
    if (widget.alEntrar) WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _correr() : null);
  }

  @override
  void didUpdateWidget(CorrePorElRiel antes) {
    super.didUpdateWidget(antes);
    if (antes.estado != widget.estado) _correr();
  }

  @override
  void dispose() {
    _paso.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _paso,
    child: widget.child,
    builder: (context, hijo) {
      final t = Movimiento.curva.transform(_paso.value);
      return Transform.translate(
        offset: Offset(-18 * (1 - t), 0),
        child: Opacity(opacity: 0.5 + 0.5 * t, child: hijo),
      );
    },
  );
}

/// Espacio entre los hijos de una columna.
class Pila extends StatelessWidget {
  const Pila({super.key, required this.children, this.hueco = 14, this.alineado = CrossAxisAlignment.stretch});

  final List<Widget> children;
  final double hueco;
  final CrossAxisAlignment alineado;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: alineado,
    children: [
      for (var i = 0; i < children.length; i++) ...[if (i > 0) SizedBox(height: hueco), children[i]],
    ],
  );
}

/// Más y menos: cuántos se quieren.
class Cantidad extends StatelessWidget {
  const Cantidad({super.key, required this.valor, required this.alCambiar, this.minimo = 1, this.maximo = 50, required this.de});

  final int valor;
  final ValueChanged<int> alCambiar;
  final int minimo;
  final int maximo;

  /// De qué, para TalkBack.
  final String de;

  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(
      color: Colores.blanco,
      borderRadius: Radios.boton,
      border: Border.all(width: 1.5, color: Colores.borde),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        BotonIcono(
          valor <= 1 && minimo == 0 ? Trazo.borrar : Trazo.menos,
          nombre: valor <= 1 && minimo == 0 ? 'Quitar $de' : 'Uno menos de $de',
          color: Colores.mora,
          alTocar: valor > minimo ? () => alCambiar(valor - 1) : null,
        ),
        ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 30),
          child: Text('$valor', textAlign: TextAlign.center, semanticsLabel: '$valor de $de', style: Letra.asap(17, peso: 700, cifras: true)),
        ),
        BotonIcono(Trazo.mas, nombre: 'Uno más de $de', color: Colores.mora, alTocar: valor < maximo ? () => alCambiar(valor + 1) : null),
      ],
    ),
  );
}
