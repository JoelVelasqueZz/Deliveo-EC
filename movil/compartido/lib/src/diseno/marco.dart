import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'estilo.dart';
import 'icono.dart';
import 'piezas.dart';
import 'trazos.dart';

/// La franja de arriba: volver, el título y lo que se usa poco, lejos del pulgar.
class BarraArriba extends StatelessWidget {
  const BarraArriba({super.key, this.titulo, this.cabeza, this.volver = false, this.alVolver, this.acciones = const [], this.debajo});

  final String? titulo;

  /// En lugar del título: el logo.
  final Widget? cabeza;
  final bool volver;
  final VoidCallback? alVolver;
  final List<Widget> acciones;
  final Widget? debajo;

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: barrasDelSistema(sobreMora: false),
    child: DecoratedBox(
      decoration: const BoxDecoration(
        color: Colores.blanco,
        border: Border(bottom: BorderSide(color: Colores.linea)),
      ),
      child: SafeArea(
        bottom: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 60),
              child: Padding(
                padding: EdgeInsets.fromLTRB(volver ? 4 : margen, 6, 6, 6),
                child: Row(
                  children: [
                    if (volver) BotonIcono(Trazo.atras, nombre: 'Volver', alTocar: alVolver ?? () => Navigator.maybePop(context)),
                    if (volver) const SizedBox(width: 4),
                    Expanded(
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child:
                            cabeza ??
                            Semantics(
                              header: true,
                              child: MediaQuery.withClampedTextScaling(
                                maxScaleFactor: 1.4,
                                child: Text(
                                  titulo ?? '',
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: Letra.asap(volver ? 20 : 24, peso: 700, alto: 1.15),
                                ),
                              ),
                            ),
                      ),
                    ),
                    ...acciones,
                  ],
                ),
              ),
            ),
            ?debajo,
          ],
        ),
      ),
    ),
  );
}

class Pestana {
  const Pestana(this.icono, this.nombre, {this.cuenta = 0});

  final Trazo icono;
  final String nombre;
  final int cuenta;
}

/// Las pestañas de abajo, con el filo mora sobre la que se mira.
class BarraAbajo extends StatelessWidget {
  const BarraAbajo({super.key, required this.pestanas, required this.actual, required this.alElegir});

  final List<Pestana> pestanas;
  final int actual;
  final ValueChanged<int> alElegir;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colores.blanco,
      border: Border(top: BorderSide(color: Colores.linea)),
    ),
    child: SafeArea(
      top: false,
      child: Row(
        children: [
          for (final (i, p) in pestanas.indexed)
            Expanded(
              child: Pulsable(
                alTocar: () => alElegir(i),
                elegido: i == actual,
                etiqueta: p.cuenta > 0 ? '${p.nombre}, ${p.cuenta}' : p.nombre,
                construir: (context, pulsado) => Container(
                  constraints: const BoxConstraints(minHeight: 66),
                  padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 2),
                  decoration: BoxDecoration(
                    color: pulsado ? Colores.panel : null,
                    border: Border(top: BorderSide(width: 3, color: i == actual ? Colores.mora : Colors.transparent)),
                  ),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      ConCuenta(
                        cuenta: p.cuenta,
                        child: Icono(p.icono, tamano: 26, color: i == actual ? Colores.mora : Colores.gris),
                      ),
                      const SizedBox(height: 3),
                      MediaQuery.withClampedTextScaling(
                        maxScaleFactor: 1.3,
                        child: Text(
                          p.nombre,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: Letra.asap(13, peso: 600, alto: 1.2, color: i == actual ? Colores.mora : Colores.gris),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    ),
  );
}

/// La acción de la pantalla, fija abajo y a la altura del pulgar.
class PieFijo extends StatelessWidget {
  const PieFijo({super.key, required this.child, this.sobreBarra = false});

  final Widget child;

  /// Si debajo hay pestañas, ellas ya dejan el espacio del sistema.
  final bool sobreBarra;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colores.blanco,
      border: Border(top: BorderSide(color: Colores.linea)),
      boxShadow: [BoxShadow(color: Color(0x142A0F1B), offset: Offset(0, -6), blurRadius: 16)],
    ),
    child: SafeArea(
      top: false,
      bottom: !sobreBarra,
      child: Padding(padding: const EdgeInsets.fromLTRB(margen, 12, margen, 12), child: child),
    ),
  );
}
