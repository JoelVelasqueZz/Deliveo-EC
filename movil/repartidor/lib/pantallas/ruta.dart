import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/entrega.dart';

/// De dónde a dónde, unidos por una línea de puntos.
class Ruta extends StatelessWidget {
  const Ruta(this.pedido, {super.key, this.grande = false});

  final Entrega pedido;
  final bool grande;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SizedBox(
              width: 24,
              child: Column(
                children: [
                  Icono(Trazo.tienda, color: Colores.gris),
                  SizedBox(height: 4),
                  Expanded(child: LineaDeCorte(vertical: true, color: Colores.borde)),
                  SizedBox(height: 4),
                ],
              ),
            ),
            Expanded(
              child: Padding(padding: const EdgeInsets.only(left: 10, bottom: 14), child: _parada('Recoger en', pedido.direccionLocal ?? pedido.local)),
            ),
          ],
        ),
      ),
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icono(Trazo.ubicacion, color: Colores.mora, tamano: 24),
          const SizedBox(width: 10),
          Expanded(child: _parada('Llevar a', pedido.destino, pedido.referencia)),
        ],
      ),
    ],
  );

  Widget _parada(String que, String donde, [String? detalle]) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(que, style: Letra.asap(13, alto: 1.3, color: Colores.gris)),
      Text(donde, style: Letra.asap(grande ? 19 : 16, peso: 600, alto: 1.3)),
      if (detalle != null) Text(detalle, style: Letra.asap(grande ? 17 : 15, alto: 1.35)),
    ],
  );
}
