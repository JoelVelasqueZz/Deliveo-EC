import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/menu.dart';

/// Un cupón con su talón: a la izquierda lo que vale, a la derecha cómo se usa.
class TalonCupon extends StatelessWidget {
  const TalonCupon(this.cupon, {super.key, this.detalles = const [], this.apagado = false, this.copiar = false, this.accion});

  final Cupon cupon;
  final List<String> detalles;
  final bool apagado;
  final bool copiar;
  final (String, VoidCallback)? accion;

  Future<void> _copiar() async {
    await Clipboard.setData(ClipboardData(text: cupon.codigo));
    avisar('Código ${cupon.codigo} copiado', TipoAviso.bien);
  }

  @override
  Widget build(BuildContext context) {
    final c = cupon;
    final (valor, texto) = c.valor;
    final color = apagado ? Colores.gris : Colores.mora;
    return ClipRRect(
      borderRadius: Radios.boton,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: Colores.blanco,
          borderRadius: Radios.boton,
          border: Border.all(color: Colores.linea),
        ),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                width: 104,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 16),
                color: apagado ? Colores.panel : Colores.moraSuave,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(valor, style: Letra.cifra(30, color: color)),
                    ),
                    Text(
                      texto,
                      textAlign: TextAlign.center,
                      style: Letra.asap(14, peso: 600, alto: 1.25, color: color),
                    ),
                  ],
                ),
              ),
              LineaDeCorte(vertical: true, color: apagado ? Colores.borde : const Color(0xFFD9A9BC)),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(14, 14, 14, 12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(c.nombre, style: Letra.asap(17, peso: 700, alto: 1.25)),
                      Text(c.donde, style: Letra.asap(15, peso: 600, alto: 1.35, color: color)),
                      if (c.descripcion.isNotEmpty) Text(c.descripcion, style: Letra.asap(15, alto: 1.35)),
                      for (final d in detalles) Text(d, style: Letra.asap(15, alto: 1.35, color: Colores.gris)),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          if (copiar)
                            Boton(
                              c.codigo,
                              icono: Trazo.copiar,
                              ancho: false,
                              tipo: TipoBoton.borde,
                              etiqueta: 'Copiar el código ${c.codigo}',
                              alTocar: _copiar,
                            )
                          else
                            Text(c.codigo, style: Letra.asap(16, peso: 700, ancho: 85, color: color)),
                          if (accion case (final nombre, final alTocar))
                            Boton(
                              nombre,
                              ancho: false,
                              tipo: copiar ? TipoBoton.principal : TipoBoton.borde,
                              etiqueta: '$nombre ${c.codigo}',
                              alTocar: alTocar,
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
