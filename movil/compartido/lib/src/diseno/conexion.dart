import 'package:flutter/widgets.dart';

import '../cuenta/servidor.dart';
import '../datos/api.dart';
import '../datos/cargador.dart';
import '../datos/formato.dart';
import 'estilo.dart';
import 'icono.dart';
import 'piezas.dart';
import 'trazos.dart';

/// Dice que lo que se ve es de antes, y ofrece volver a intentarlo.
class FranjaSinConexion extends StatelessWidget {
  const FranjaSinConexion(this.cargador, {super.key});

  final Cargador<Object> cargador;

  @override
  Widget build(BuildContext context) {
    if (cargador.error == null || cargador.datos == null) return const SizedBox.shrink();
    final motivo = cargador.sinConexion ? 'Sin conexión' : 'No se pudo actualizar';
    return Semantics(
      liveRegion: true,
      child: Container(
        color: Colores.maracuyaSuave,
        padding: const EdgeInsets.fromLTRB(margen, 4, 4, 4),
        child: Row(
          children: [
            const Icono(Trazo.alerta, color: Colores.maracuyaTexto),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                cargador.actualizado == null ? motivo : '$motivo. Ves lo de las ${hora(cargador.actualizado)}.',
                style: Letra.asap(15, peso: 600, alto: 1.3, color: Colores.maracuyaTexto),
              ),
            ),
            Boton('Reintentar', ancho: false, tipo: TipoBoton.fantasma, alTocar: cargador.cargar),
          ],
        ),
      ),
    );
  }
}

/// Cuando no hay nada que enseñar porque no se pudo cargar.
class NoCargo extends StatelessWidget {
  const NoCargo(this.cargador, {super.key, required this.titulo});

  final Cargador<Object> cargador;
  final String titulo;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    child: Vacio(
      icono: Trazo.alerta,
      titulo: cargador.sinConexion ? 'Sin conexión' : titulo,
      texto: cargador.sinConexion
          ? 'Revisa tus datos o tu wifi. Se carga solo en cuanto vuelva.'
          : mensajeDe(cargador.error!, 'Inténtalo de nuevo en un momento.'),
      salida: Column(
        children: [
          Boton('Intentar de nuevo', ancho: false, alTocar: cargador.cargar),
          if (cargador.sinConexion) const EnlaceServidor(),
        ],
      ),
    ),
  );
}
