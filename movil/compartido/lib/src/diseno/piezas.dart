import 'package:flutter/material.dart';

import 'estilo.dart';
import 'icono.dart';
import 'trazos.dart';

/// Algo que se toca: se hunde un poco al pulsarlo y TalkBack lo lee como botón.
class Pulsable extends StatefulWidget {
  const Pulsable({super.key, required this.alTocar, required this.construir, this.etiqueta, this.elegido, this.boton = true});

  final VoidCallback? alTocar;
  final Widget Function(BuildContext context, bool pulsado) construir;

  /// Lo que lee TalkBack en lugar del contenido.
  final String? etiqueta;
  final bool? elegido;
  final bool boton;

  @override
  State<Pulsable> createState() => _PulsableState();
}

class _PulsableState extends State<Pulsable> {
  bool _pulsado = false;

  void _poner(bool valor) {
    if (_pulsado != valor && mounted) setState(() => _pulsado = valor);
  }

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    button: widget.boton,
    enabled: widget.alTocar != null,
    selected: widget.elegido,
    label: widget.etiqueta,
    onTap: widget.alTocar,
    excludeSemantics: widget.etiqueta != null,
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      excludeFromSemantics: true,
      onTap: widget.alTocar,
      onTapDown: widget.alTocar == null ? null : (_) => _poner(true),
      onTapUp: (_) => _poner(false),
      onTapCancel: () => _poner(false),
      child: widget.construir(context, _pulsado),
    ),
  );
}

enum TipoBoton {
  principal(Colores.mora, Colores.moraFuerte, Colores.blanco, null),
  borde(Colores.blanco, Colores.panel, Colores.tinta, Colores.borde),
  fantasma(Color(0x00FFFFFF), Colores.moraSuave, Colores.mora, null),
  bien(Colores.hoja, Colores.hojaFuerte, Colores.blanco, null),
  peligro(Colores.rojo, Colores.rojoFuerte, Colores.blanco, null),
  peligroSuave(Colores.blanco, Colores.rojoSuave, Colores.rojo, Color(0xFFE3BDB9));

  const TipoBoton(this.fondo, this.pulsado, this.texto, this.contorno);
  final Color fondo;
  final Color pulsado;
  final Color texto;
  final Color? contorno;
}

/// Uno principal por pantalla. El grande es para la acción que se hace con el pulgar.
class Boton extends StatelessWidget {
  const Boton(
    this.texto, {
    super.key,
    required this.alTocar,
    this.icono,
    this.tipo = TipoBoton.principal,
    this.grande = false,
    this.ancho = true,
    this.ocupado,
    this.etiqueta,
  });

  final String texto;
  final VoidCallback? alTocar;
  final Trazo? icono;
  final TipoBoton tipo;
  final bool grande;

  /// Si ocupa todo el ancho.
  final bool ancho;

  /// Lo que dice mientras trabaja. Con él puesto no se puede tocar.
  final String? ocupado;
  final String? etiqueta;

  @override
  Widget build(BuildContext context) {
    final trabajando = ocupado != null;
    final activo = alTocar != null && !trabajando;
    final color = activo ? tipo.texto : Colores.gris;
    return Pulsable(
      alTocar: activo ? alTocar : null,
      etiqueta: etiqueta,
      construir: (context, pulsado) => AnimatedContainer(
        duration: Movimiento.de(context, 120),
        width: ancho ? double.infinity : null,
        constraints: BoxConstraints(minHeight: grande ? 60 : 48),
        transform: Matrix4.translationValues(0, pulsado ? 1 : 0, 0),
        padding: EdgeInsets.symmetric(horizontal: grande ? 20 : 16, vertical: 8),
        decoration: BoxDecoration(
          color: !activo && tipo != TipoBoton.fantasma ? Colores.desactivado : (pulsado ? tipo.pulsado : tipo.fondo),
          borderRadius: Radios.boton,
          border: Border.all(width: 1.5, color: activo ? (tipo.contorno ?? Colors.transparent) : Colors.transparent),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: ancho ? MainAxisSize.max : MainAxisSize.min,
          children: [
            if (trabajando) ...[
              Giro(tamano: 20, color: color),
              const SizedBox(width: 10),
            ] else if (icono != null) ...[
              Icono(icono!, color: color, tamano: grande ? 24 : 20),
              const SizedBox(width: 8),
            ],
            Flexible(
              child: Text(
                ocupado ?? texto,
                textAlign: TextAlign.center,
                style: Letra.asap(grande ? 19 : 16, peso: 600, alto: 1.2, color: color),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class BotonIcono extends StatelessWidget {
  const BotonIcono(this.icono, {super.key, required this.nombre, required this.alTocar, this.color = Colores.tinta, this.cuenta = 0});

  final Trazo icono;

  /// Lo que hace, para TalkBack.
  final String nombre;
  final VoidCallback? alTocar;
  final Color color;

  /// Un número encima, sobre maracuyá. Cero no se ve.
  final int cuenta;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    etiqueta: cuenta > 0 ? '$nombre, $cuenta sin leer' : nombre,
    construir: (context, pulsado) => Container(
      width: 48,
      height: 48,
      decoration: BoxDecoration(color: pulsado ? const Color(0x122A0F1B) : null, borderRadius: Radios.boton),
      child: Center(
        child: ConCuenta(
          cuenta: cuenta,
          child: Icono(icono, color: alTocar == null ? Colores.borde : color, tamano: 24),
        ),
      ),
    ),
  );
}

class ConCuenta extends StatelessWidget {
  const ConCuenta({super.key, required this.cuenta, required this.child});

  final int cuenta;
  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    clipBehavior: Clip.none,
    children: [
      child,
      if (cuenta > 0)
        Positioned(
          top: -8,
          left: 13,
          child: Container(
            constraints: const BoxConstraints(minWidth: 20),
            height: 20,
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 5),
            decoration: const BoxDecoration(color: Colores.maracuya, borderRadius: BorderRadius.all(Radius.circular(10))),
            child: Text(cuenta > 99 ? '99+' : '$cuenta', textScaler: TextScaler.noScaling, style: Letra.asap(12, peso: 700, alto: 1, cifras: true)),
          ),
        ),
    ],
  );
}

/// El texto subrayado que lleva a otra parte. Mide 48 de alto aunque se vea chico.
class Enlace extends StatelessWidget {
  const Enlace(this.texto, {super.key, required this.alTocar});

  final String texto;
  final VoidCallback? alTocar;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    construir: (context, pulsado) => ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 48),
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: Text(
          texto,
          textAlign: TextAlign.center,
          style: Letra.asap(
            16,
            peso: 600,
            color: alTocar == null ? Colores.gris : (pulsado ? Colores.moraFuerte : Colores.mora),
          ).copyWith(decoration: TextDecoration.underline, decorationColor: Colores.mora),
        ),
      ),
    ),
  );
}

/// Lo único que gira: dice que algo está en marcha.
class Giro extends StatefulWidget {
  const Giro({super.key, this.tamano = 34, this.color = Colores.mora});

  final double tamano;
  final Color color;

  @override
  State<Giro> createState() => _GiroState();
}

class _GiroState extends State<Giro> with SingleTickerProviderStateMixin {
  // Sigue girando aunque se pida quitar las animaciones, más lento: sin esto no se sabe que está cargando
  late final _vuelta = AnimationController(vsync: this, duration: const Duration(milliseconds: 800), animationBehavior: AnimationBehavior.preserve);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _vuelta
      ..duration = Duration(milliseconds: Movimiento.quieto(context) ? 2500 : 800)
      ..repeat();
  }

  @override
  void dispose() {
    _vuelta.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RotationTransition(
    turns: _vuelta,
    child: SizedBox.square(
      dimension: widget.tamano,
      child: CustomPaint(painter: _PintorGiro(widget.color, widget.tamano > 24 ? 4 : 2.5)),
    ),
  );
}

class _PintorGiro extends CustomPainter {
  _PintorGiro(this.color, this.grosor);

  final Color color;
  final double grosor;

  @override
  void paint(Canvas canvas, Size size) {
    final aro = (Offset.zero & size).deflate(grosor / 2);
    final pincel = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = grosor;
    canvas
      ..drawArc(aro, 0, 6.2832, false, pincel..color = color.withValues(alpha: 0.18))
      ..drawArc(aro, -1.5708, 1.5708, false, pincel..color = color);
  }

  @override
  bool shouldRepaint(_PintorGiro antes) => antes.color != color;
}

class Cargando extends StatelessWidget {
  const Cargando(this.texto, {super.key});

  final String texto;

  @override
  Widget build(BuildContext context) => Center(
    child: Semantics(
      liveRegion: true,
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Giro(),
            const SizedBox(height: 14),
            Text(
              texto,
              textAlign: TextAlign.center,
              style: Letra.asap(16, color: Colores.gris),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Lo que se ve cuando no hay nada, o cuando algo no se pudo cargar. "salida" es lo que se puede hacer.
class Vacio extends StatelessWidget {
  const Vacio({super.key, required this.icono, required this.titulo, this.texto, this.salida});

  final Trazo icono;
  final String titulo;
  final String? texto;
  final Widget? salida;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 40),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 72,
            height: 72,
            alignment: Alignment.center,
            decoration: const BoxDecoration(color: Colores.moraSuave, shape: BoxShape.circle),
            child: Icono(icono, color: Colores.mora, tamano: 34),
          ),
          const SizedBox(height: 18),
          Semantics(
            header: true,
            child: Text(titulo, textAlign: TextAlign.center, style: Letra.asap(21, peso: 700, alto: 1.2)),
          ),
          if (texto != null) ...[
            const SizedBox(height: 8),
            Text(
              texto!,
              textAlign: TextAlign.center,
              style: Letra.asap(16, color: Colores.gris),
            ),
          ],
          if (salida != null) ...[const SizedBox(height: 22), salida!],
        ],
      ),
    ),
  );
}

enum Tono {
  neutro(Colores.desactivado, Colores.tinta),
  pide(Colores.maracuyaSuave, Colores.maracuyaTexto),
  activo(Colores.maracuya, Colores.tinta),
  bien(Colores.hojaSuave, Colores.hojaFuerte),
  mora(Colores.moraSuave, Colores.mora),
  mal(Colores.rojoSuave, Colores.rojoFuerte);

  const Tono(this.fondo, this.texto);
  final Color fondo;
  final Color texto;
}

/// Una palabra sobre un color: el estado de algo.
class Insignia extends StatelessWidget {
  const Insignia(this.texto, {super.key, this.tono = Tono.neutro});

  final String texto;
  final Tono tono;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
    decoration: BoxDecoration(color: tono.fondo, borderRadius: Radios.campo),
    child: Text(texto, style: Letra.asap(13, peso: 600, alto: 1.25, color: tono.texto)),
  );
}

/// Un mensaje dentro de la página.
class Mensaje extends StatelessWidget {
  const Mensaje(this.texto, {super.key, this.tono = Tono.mal, this.icono, this.accion});

  final String texto;
  final Tono tono;
  final Trazo? icono;
  final Widget? accion;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(color: tono == Tono.neutro ? Colores.panel : tono.fondo, borderRadius: Radios.boton),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icono(
                icono ??
                    switch (tono) {
                      Tono.mal => Trazo.alerta,
                      Tono.pide || Tono.activo => Trazo.reloj,
                      Tono.bien => Trazo.listo,
                      _ => Trazo.info,
                    },
                color: tono.texto,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(texto, style: Letra.asap(16, color: tono.texto)),
              ),
            ],
          ),
          if (accion != null) Padding(padding: const EdgeInsets.only(top: 12), child: accion),
        ],
      ),
    ),
  );
}

/// Un bloque con algo que leer o que hacer.
class Caja extends StatelessWidget {
  const Caja({super.key, required this.child, this.relleno = const EdgeInsets.all(18)});

  final Widget child;
  final EdgeInsets relleno;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: relleno,
    decoration: BoxDecoration(
      color: Colores.blanco,
      borderRadius: Radios.boton,
      border: Border.all(color: Colores.linea),
    ),
    child: child,
  );
}

/// Un dato a la izquierda y su valor a la derecha.
class Fila extends StatelessWidget {
  const Fila(this.nombre, this.valor, {super.key, this.detalle, this.fuerte = false});

  final String nombre;
  final String valor;
  final String? detalle;
  final bool fuerte;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(nombre, style: fuerte ? Letra.asap(21, peso: 700, alto: 1.25) : Letra.asap(16, color: Colores.gris)),
                if (detalle != null) Text(detalle!, style: Letra.asap(13, color: Colores.gris)),
              ],
            ),
          ),
          const SizedBox(width: 16),
          Text(valor, textAlign: TextAlign.right, style: fuerte ? Letra.asap(21, peso: 700, alto: 1.25, cifras: true) : Letra.asap(16, cifras: true)),
        ],
      ),
    ),
  );
}

/// La inicial del nombre, donde iría una foto.
class Inicial extends StatelessWidget {
  const Inicial(this.nombre, {super.key, this.tamano = 34});

  final String nombre;
  final double tamano;

  static String de(String nombre) {
    final partes = nombre.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (partes.isEmpty) return '?';
    return [partes.first, if (partes.length > 1) partes.last].map((p) => p.characters.first.toUpperCase()).join();
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: tamano,
      height: tamano,
      alignment: Alignment.center,
      decoration: const BoxDecoration(color: Colores.moraSuave, borderRadius: Radios.boton),
      child: Text(
        de(nombre),
        textScaler: TextScaler.noScaling,
        style: Letra.asap(tamano * 0.4, peso: 700, alto: 1, color: Colores.mora),
      ),
    ),
  );
}
