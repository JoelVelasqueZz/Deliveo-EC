import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/entrega.dart';
import '../datos/reparto.dart';
import 'disponibles.dart';
import 'entregado.dart';
import 'entregas.dart';
import 'ganancias.dart';

/// Las tres pestañas. Abre donde hace falta: en la entrega que lleva, o en los pedidos disponibles.
class Inicio extends StatefulWidget {
  const Inicio({super.key});

  @override
  State<Inicio> createState() => _InicioState();
}

class _InicioState extends State<Inicio> {
  late final _reparto = Reparto(Servicios.de(context));

  /// Nula hasta saber si lleva algo.
  int? _pestana;

  @override
  void initState() {
    super.initState();
    _reparto
      ..alLlegarPedido = _alLlegarPedido
      ..entregas.addListener(_elegirPestana)
      ..resueltas.addListener(_alResolver)
      ..empezar();
  }

  @override
  void dispose() {
    _reparto.dispose();
    super.dispose();
  }

  void _elegirPestana() {
    final Cargador(:datos, :error) = _reparto.entregas;
    if (_pestana != null || (datos == null && error == null)) return;
    setState(() => _pestana = datos?.isNotEmpty ?? false ? 1 : 0);
  }

  void _alLlegarPedido() {
    // Solo si está mirando la lista: en plena entrega, un pedido nuevo es ruido
    if (_pestana == 0) HapticFeedback.heavyImpact();
  }

  void _alResolver() {
    final Entrega? entrega = _reparto.resueltas.value;
    if (entrega == null) return;
    _reparto.resueltas.value = null;
    _celebrar(entrega);
  }

  Future<void> _celebrar(Entrega entrega) async {
    await irA<void>(context, PantallaEntregado(entrega, quedan: _reparto.entregas.datos?.length ?? 0));
    // Terminada la última, lo siguiente es buscar otra
    if (mounted && (_reparto.entregas.datos?.isEmpty ?? false)) setState(() => _pestana = 0);
  }

  @override
  Widget build(BuildContext context) {
    final pestana = _pestana;
    if (pestana == null) return const Scaffold(body: Cargando('Buscando tus entregas...'));
    return ListenableBuilder(
      listenable: Listenable.merge([_reparto, _reparto.entregas]),
      builder: (context, _) => Scaffold(
        body: Column(
          children: [
            BarraArriba(
              titulo: const ['Disponibles', 'Mis entregas', 'Mis ganancias'][pestana],
              acciones: [
                const Campana(vacio: 'Aquí te avisamos de tus entregas, tus propinas y el efectivo que entregas.'),
                BotonIcono(
                  Trazo.persona,
                  nombre: 'Tu cuenta',
                  alTocar: () => irA(context, const PantallaCuenta(rol: 'Repartidor')),
                ),
              ],
            ),
            Expanded(
              child: IndexedStack(
                index: pestana,
                children: [
                  Disponibles(_reparto, alAceptar: () => setState(() => _pestana = 1)),
                  Entregas(_reparto, alEntregar: _celebrar, alBuscar: () => setState(() => _pestana = 0)),
                  VistaGanancias(_reparto),
                ],
              ),
            ),
          ],
        ),
        bottomNavigationBar: BarraAbajo(
          actual: pestana,
          alElegir: (i) => setState(() => _pestana = i),
          pestanas: [
            const Pestana(Trazo.bolsa, 'Disponibles'),
            Pestana(Trazo.moto, 'Entregas', cuenta: _reparto.entregas.datos?.length ?? 0),
            const Pestana(Trazo.efectivo, 'Ganancias'),
          ],
        ),
      ),
    );
  }
}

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
      salida: Boton('Intentar de nuevo', ancho: false, alTocar: cargador.cargar),
    ),
  );
}
