import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'estilo.dart';
import 'icono.dart';
import 'piezas.dart';
import 'trazos.dart';

/// Confirma con un solo gesto del pulgar. No se activa con un roce ni pide leer una pregunta.
/// Con TalkBack es un botón normal.
class Deslizar extends StatefulWidget {
  const Deslizar(this.texto, {super.key, required this.accion, required this.alCompletar, this.ocupado, this.icono = Trazo.derecha});

  final String texto;

  /// Lo que hace, para TalkBack: "Llevar este pedido".
  final String accion;

  /// Si devuelve false, el tirador vuelve al principio.
  final Future<bool> Function()? alCompletar;

  /// Lo que dice mientras trabaja.
  final String? ocupado;
  final Trazo icono;

  static const alto = 68.0;

  @override
  State<Deslizar> createState() => _DeslizarState();
}

class _DeslizarState extends State<Deslizar> with SingleTickerProviderStateMixin {
  static const _tirador = 56.0;
  static const _borde = (Deslizar.alto - _tirador) / 2;

  late final _avance = AnimationController(vsync: this, duration: const Duration(milliseconds: 220));
  bool _trabajando = false;
  double _desde = 0;

  /// El siguiente paso empieza con el tirador en su sitio, aunque ocupe el mismo lugar en la pantalla.
  @override
  void didUpdateWidget(Deslizar antes) {
    super.didUpdateWidget(antes);
    if (antes.accion != widget.accion) _avance.value = 0;
  }

  @override
  void dispose() {
    _avance.dispose();
    super.dispose();
  }

  void _volver() => Movimiento.quieto(context) ? _avance.value = 0 : _avance.animateBack(0, curve: Movimiento.curva);

  Future<void> _completar() async {
    if (_trabajando || widget.alCompletar == null) return;
    setState(() => _trabajando = true);
    _avance.value = 1;
    HapticFeedback.mediumImpact();
    var bien = false;
    try {
      bien = await widget.alCompletar!();
    } finally {
      if (mounted) {
        setState(() => _trabajando = false);
        if (!bien) _volver();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final activo = widget.alCompletar != null && !_trabajando;
    return Semantics(
      container: true,
      button: true,
      enabled: activo,
      label: _trabajando ? (widget.ocupado ?? widget.texto) : widget.accion,
      onTap: activo ? _completar : null,
      excludeSemantics: true,
      child: LayoutBuilder(
        builder: (context, medida) {
          final recorrido = medida.maxWidth - _tirador - _borde * 2;
          return GestureDetector(
            // Solo desde el tirador: arrastrar por el medio no cuenta
            onHorizontalDragStart: activo ? (d) => _desde = d.localPosition.dx <= _tirador + _borde * 3 ? d.localPosition.dx : -1 : null,
            onHorizontalDragUpdate: activo ? (d) => _desde < 0 ? null : _avance.value = ((d.localPosition.dx - _desde) / recorrido).clamp(0.0, 1.0) : null,
            onHorizontalDragEnd: activo ? (_) => _desde < 0 ? null : (_avance.value > 0.82 ? _completar() : _volver()) : null,
            onHorizontalDragCancel: activo ? _volver : null,
            child: AnimatedBuilder(
              animation: _avance,
              builder: (context, _) => Container(
                height: Deslizar.alto,
                decoration: BoxDecoration(color: widget.alCompletar == null ? Colores.desactivado : Colores.mora, borderRadius: Radios.ventana),
                child: Stack(
                  children: [
                    // Lo ya recorrido
                    Positioned(
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: _tirador + _borde * 2 + recorrido * _avance.value,
                      child: DecoratedBox(
                        decoration: BoxDecoration(color: _avance.value > 0 ? Colores.moraFuerte : Colors.transparent, borderRadius: Radios.ventana),
                      ),
                    ),
                    Positioned.fill(
                      left: _trabajando ? 16 : _tirador + _borde * 2,
                      right: 16,
                      child: Center(
                        child: _trabajando
                            ? Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Giro(tamano: 22, color: Colores.blanco),
                                  const SizedBox(width: 12),
                                  Flexible(
                                    child: Text(widget.ocupado ?? 'Un momento...', style: Letra.asap(19, peso: 600, alto: 1.15, color: Colores.blanco)),
                                  ),
                                ],
                              )
                            : Opacity(
                                opacity: (1 - _avance.value * 1.6).clamp(0.0, 1.0),
                                child: MediaQuery.withClampedTextScaling(
                                  maxScaleFactor: 1.35,
                                  child: Text(
                                    widget.texto,
                                    textAlign: TextAlign.center,
                                    maxLines: 2,
                                    style: Letra.asap(19, peso: 600, alto: 1.15, color: widget.alCompletar == null ? Colores.gris : Colores.blanco),
                                  ),
                                ),
                              ),
                      ),
                    ),
                    if (!_trabajando)
                      Positioned(
                        left: _borde + recorrido * _avance.value,
                        top: _borde,
                        child: Container(
                          width: _tirador,
                          height: _tirador,
                          alignment: Alignment.center,
                          decoration: const BoxDecoration(color: Colores.blanco, borderRadius: BorderRadius.all(Radius.circular(10))),
                          child: Icono(widget.icono, color: widget.alCompletar == null ? Colores.borde : Colores.mora, tamano: 28, grosor: 2.25),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
