import 'package:flutter/material.dart';

import 'estilo.dart';
import 'piezas.dart';
import 'trazos.dart';

/// Abre una hoja que sube desde abajo, a la altura del pulgar.
Future<T?> abrirHoja<T>(BuildContext context, WidgetBuilder construir) => showModalBottomSheet<T>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  backgroundColor: Colores.blanco,
  barrierColor: Colores.velo,
  barrierLabel: 'Cerrar',
  elevation: 0,
  shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(14))),
  clipBehavior: Clip.antiAlias,
  sheetAnimationStyle: Movimiento.quieto(context)
      ? AnimationStyle.noAnimation
      : const AnimationStyle(duration: Duration(milliseconds: 220), reverseDuration: Duration(milliseconds: 160), curve: Movimiento.curva),
  builder: construir,
);

/// Mientras algo se envía, la hoja no se puede cerrar arrastrándola: PopScope no detiene ese gesto.
class SinArrastre extends StatelessWidget {
  const SinArrastre({super.key, required this.activo, required this.child});

  final bool activo;
  final Widget child;

  @override
  Widget build(BuildContext context) =>
      GestureDetector(behavior: activo ? HitTestBehavior.opaque : null, onVerticalDragStart: activo ? (_) {} : null, child: child);
}

/// Título y botón de cerrar arriba, lo que se lee en medio y los botones fijos abajo, sobre el teclado.
class Hoja extends StatelessWidget {
  const Hoja({super.key, required this.titulo, required this.child, this.pie, this.ocupada = false, this.relleno = const EdgeInsets.fromLTRB(18, 8, 18, 20)});

  final String titulo;
  final Widget child;
  final List<Widget>? pie;

  /// Mientras guarda no se cierra.
  final bool ocupada;
  final EdgeInsets relleno;

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !ocupada,
    child: SinArrastre(
      activo: ocupada,
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 10, 6, 0),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: Semantics(header: true, child: Text(titulo, style: Letra.asap(21, peso: 700, alto: 1.25))),
                    ),
                  ),
                  BotonIcono(Trazo.cerrar, nombre: 'Cerrar', alTocar: ocupada ? null : () => Navigator.pop(context)),
                ],
              ),
            ),
            Flexible(
              child: SingleChildScrollView(padding: relleno, child: child),
            ),
            if (pie != null)
              Container(
                padding: EdgeInsets.fromLTRB(18, 12, 18, 16 + MediaQuery.viewPaddingOf(context).bottom * (MediaQuery.viewInsetsOf(context).bottom > 0 ? 0 : 1)),
                decoration: const BoxDecoration(
                  border: Border(top: BorderSide(color: Colores.linea)),
                ),
                child: BotonesEnFila(pie!),
              )
            else
              SizedBox(height: MediaQuery.viewPaddingOf(context).bottom),
          ],
        ),
      ),
    ),
  );
}

/// Uno al lado del otro si caben; si la letra es grande, uno encima del otro.
class BotonesEnFila extends StatelessWidget {
  const BotonesEnFila(this.botones, {super.key});

  final List<Widget> botones;

  @override
  Widget build(BuildContext context) {
    final aprieta = MediaQuery.textScalerOf(context).scale(16) > 20;
    if (aprieta && botones.length > 1) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final (i, b) in botones.reversed.indexed)
            Padding(
              padding: EdgeInsets.only(top: i > 0 ? 10 : 0),
              child: b,
            ),
        ],
      );
    }
    return Row(
      children: [
        for (final (i, b) in botones.indexed)
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(left: i > 0 ? 10 : 0),
              child: b,
            ),
          ),
      ],
    );
  }
}

/// Una pregunta de sí o no.
Future<bool> preguntar(
  BuildContext context,
  String titulo, {
  String? texto,
  String confirmar = 'Sí, continuar',
  String cancelar = 'No',
  bool peligro = false,
}) async =>
    await abrirHoja<bool>(
      context,
      (context) => Hoja(
        titulo: titulo,
        pie: [
          Boton(cancelar, tipo: TipoBoton.borde, alTocar: () => Navigator.pop(context, false)),
          Boton(confirmar, tipo: peligro ? TipoBoton.peligro : TipoBoton.principal, alTocar: () => Navigator.pop(context, true)),
        ],
        child: texto == null ? const SizedBox.shrink() : Text(texto, style: Letra.normal),
      ),
    ) ??
    false;
