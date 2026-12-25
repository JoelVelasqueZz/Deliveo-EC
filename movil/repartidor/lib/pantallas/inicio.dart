import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/entrega.dart';
import '../datos/reparto.dart';
import 'disponibles.dart';
import 'entregado.dart';
import 'entregas.dart';
import 'ganancias.dart';
import 'pedido.dart';

/// Las tres pestañas. Abre donde hace falta: en la entrega que lleva, o en los pedidos disponibles.
class Inicio extends StatefulWidget {
  const Inicio({super.key});

  @override
  State<Inicio> createState() => _InicioState();
}

class _InicioState extends State<Inicio> {
  late final _servicios = Servicios.de(context);
  late final _reparto = Reparto(_servicios);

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
    _servicios.avisador.tocada.addListener(_alTocarAviso);
    _alTocarAviso(); // pudo abrirse la app con ese toque
  }

  @override
  void dispose() {
    _servicios.avisador.tocada.removeListener(_alTocarAviso);
    _reparto.dispose();
    super.dispose();
  }

  void _alTocarAviso() {
    final n = _servicios.avisador.tocada.value;
    if (n == null) return;
    _servicios.avisador.tocada.value = null;
    WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _abrirAviso(n) : null);
    WidgetsBinding.instance.ensureVisualUpdate();
  }

  Future<void> _abrirAviso(Notificacion n) async {
    if (n.tipo != tipoDisponible) {
      setState(() => _pestana = 2); // los demás son propinas
      return _servicios.leida(n);
    }
    setState(() => _pestana = 0);
    await _reparto.disponibles.cargar();
    final pedido = _reparto.disponibles.datos?.where((e) => e.id == n.pedido).firstOrNull;
    if (!mounted) return;
    if (pedido == null) return avisar('Ese pedido ya lo lleva otra persona', TipoAviso.info);
    if (await irA<bool>(context, PantallaPedido(_reparto, pedido)) ?? false) setState(() => _pestana = 1);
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
    // La lista puede no haberse puesto al día todavía: la que acaba de entregar no cuenta
    final quedan = _reparto.entregas.datos?.where((e) => e.id != entrega.id).length ?? 0;
    await irA<void>(context, PantallaEntregado(entrega, quedan: quedan));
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
                const Campana(vacio: 'Aquí te avisamos cuando un cliente te deja propina después de la entrega.'),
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
