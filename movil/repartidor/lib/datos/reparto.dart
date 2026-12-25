import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/foundation.dart';

import 'entrega.dart';
import 'ganancias.dart';

/// Un aviso del teléfono que no está en la campana: hay un pedido para llevar.
const tipoDisponible = 'disponible';

enum Paso { aceptar, recoger, entregar }

/// Se cortó la conexión justo al hacer algo y no se pudo saber si quedó hecho.
class Duda implements Exception {
  const Duda();
}

/// Lo que lleva el repartidor y lo que puede hacer con ello.
///
/// Nada se hace sin conexión ni se deja en cola: el PIN y el dueño de cada pedido los decide el servidor.
class Reparto extends ChangeNotifier {
  Reparto(this.servicios) {
    final Servicios(:api, :enVivo) = servicios;
    disponibles = Cargador(
      pedir: () => api.get('/delivery/available-orders'),
      leer: (d) => Entrega.lista(d, 'orders'),
      enVivo: enVivo,
      interesa: (e) => e.tipo == 'available',
      alCargar: _mirarNuevos,
    );
    entregas = Cargador(
      pedir: () => api.get('/delivery/my-deliveries'),
      leer: (d) => Entrega.lista(d, 'deliveries')..sort((a, b) => a.enCamino == b.enCamino ? 0 : (a.enCamino ? -1 : 1)),
      enVivo: enVivo,
      interesa: (e) => e.tipo != 'available',
      api: api,
      copia: 'entregas',
      alCargar: (_) => unawaited(_resolverDudas()),
    );
    ganancias = Cargador(
      pedir: () => api.get('/delivery/earnings'),
      leer: Ganancias.new,
      enVivo: enVivo,
      interesa: (e) => e.tipo != 'available',
      api: api,
      copia: 'ganancias',
    );
    entregas.addListener(_mirarBloqueados);
  }

  final Servicios servicios;
  late final Cargador<List<Entrega>> disponibles;
  late final Cargador<List<Entrega>> entregas;
  late final Cargador<Ganancias> ganancias;

  /// Los que acaban de llegar mientras se miraba la lista.
  final nuevos = <String>{};
  Set<String>? _vistos;
  VoidCallback? alLlegarPedido;

  /// Los que se dieron por entregados después de una duda. La pantalla los celebra y los quita de aquí.
  final resueltas = ValueNotifier<Entrega?>(null);
  final _dudas = <String, (Paso, Entrega)>{};
  Timer? _porPin;
  bool _cerrado = false;

  Api get _api => servicios.api;

  static const _clave = 'recibir_minimizada';

  /// Si quiere enterarse de los pedidos con la app minimizada. Lo enciende y lo apaga el repartidor.
  bool _minimizada = false;
  bool get minimizada => _minimizada && servicios.avisador.permitido;

  Future<void> recibirMinimizada(bool si) async {
    if (si && !await activarAvisos(servicios)) return;
    _ponerMinimizada(si);
    await _api.almacen.guardar(_clave, si ? 'si' : 'no');
  }

  void _ponerMinimizada(bool si) {
    if (_cerrado) return;
    _minimizada = si;
    si ? servicios.avisador.seguir('Recibiendo pedidos', 'Te avisamos aunque uses otra app') : servicios.avisador.dejar(yaMismo: true);
    notifyListeners();
  }

  void empezar() {
    servicios.avisador.addListener(notifyListeners); // el permiso se puede quitar en los ajustes
    unawaited(
      _api.almacen.leer(_clave).then((v) {
        if (v == 'si') _ponerMinimizada(true);
      }),
    );
    unawaited(entregas.empezar());
    unawaited(disponibles.empezar());
    unawaited(ganancias.empezar());
    unawaited(servicios.bandeja.empezar());
  }

  void _mirarNuevos(List<Entrega> lista) {
    final ahora = {for (final e in lista) e.id};
    final antes = _vistos;
    _vistos = ahora;
    nuevos.removeWhere((id) => !ahora.contains(id));
    antes?.difference(ahora).forEach(servicios.avisador.quitar); // ya lo lleva otro
    if (antes == null) return; // la primera vez, todos son "nuevos"
    final llegados = ahora.difference(antes);
    if (llegados.isEmpty) return;
    nuevos.addAll(llegados);
    alLlegarPedido?.call();
    // En plena entrega, un pedido nuevo es ruido
    if (!minimizada || servicios.enVivo.alFrente || (entregas.datos?.isNotEmpty ?? false)) return;
    for (final e in lista.where((e) => llegados.contains(e.id))) {
      servicios.avisador.mostrar(
        Notificacion({
          'type': tipoDisponible,
          'related_order_id': e.id,
          'title': e.gana == null ? 'Pedido disponible' : 'Pedido disponible: ganas ${dinero(e.gana)}',
          'message': '${e.local}, hacia ${e.destino}',
        }),
      );
    }
  }

  /// El servidor no avisa cuando el cliente genera otro PIN: con uno bloqueado se pregunta cada poco.
  void _mirarBloqueados() {
    final hay = entregas.datos?.any((e) => e.pinBloqueado) ?? false;
    if (!hay) {
      _porPin?.cancel();
      _porPin = null;
    } else {
      _porPin ??= Timer.periodic(const Duration(seconds: 5), (_) => entregas.cargar());
    }
  }

  bool dudaDe(String id) => _dudas.containsKey(id);

  Future<void> aceptar(Entrega e) => _hacer(Paso.aceptar, e, () => _api.post('/delivery/accept-order/${e.id}'));
  Future<void> recoger(Entrega e) => _hacer(Paso.recoger, e, () => _api.patch('/delivery/mark-delivering/${e.id}'));
  Future<void> entregar(Entrega e, [String? pin]) => _hacer(Paso.entregar, e, () => _api.patch('/delivery/confirm-delivery/${e.id}', {'pin': ?pin}));

  Future<void> _hacer(Paso paso, Entrega e, Future<Datos> Function() accion) async {
    try {
      await accion();
    } on ErrorApi catch (error) {
      // Un 502 o un 504 los pone el gateway: tampoco dicen si el servicio llegó a hacerlo
      if (error is! SinConexion && error.estado < 502) rethrow;
      // Pudo quedar hecho aunque no volviera la respuesta: se pregunta antes de decir que falló
      final bool hecho;
      try {
        hecho = await _quedoHecho(paso, e.id);
      } on ErrorApi {
        _dudas[e.id] = (paso, e);
        notifyListeners();
        throw const Duda();
      }
      if (!hecho) rethrow;
    } finally {
      if (!_cerrado) {
        // Se espera a la lista: al volver, la pantalla ya muestra lo que pasó
        await entregas.cargar();
        unawaited(disponibles.cargar());
        if (paso == Paso.entregar) unawaited(ganancias.cargar());
      }
    }
  }

  Future<bool> _quedoHecho(Paso paso, String id) async {
    final mias = Entrega.lista(await _api.get('/delivery/my-deliveries'), 'deliveries').where((x) => x.id == id).firstOrNull;
    return switch (paso) {
      Paso.aceptar => mias != null,
      Paso.recoger => mias?.enCamino ?? false,
      Paso.entregar => mias == null && Entrega.lista(await _api.get('/delivery/history'), 'history').any((x) => x.id == id),
    };
  }

  /// Vuelve la conexión: se averigua qué pasó con lo que quedó a medias.
  Future<void> _resolverDudas() async {
    for (final MapEntry(key: id, value: (paso, entrega)) in _dudas.entries.toList()) {
      try {
        final hecho = await _quedoHecho(paso, id);
        if (_cerrado || _dudas.remove(id) == null) return;
        if (!hecho) {
          avisar(switch (paso) {
            Paso.aceptar => 'El pedido ${entrega.numeroCorto} no quedó aceptado',
            Paso.recoger => 'El pedido ${entrega.numeroCorto} no quedó marcado como recogido. Hazlo otra vez.',
            Paso.entregar => 'La entrega ${entrega.numeroCorto} no quedó confirmada. Hazlo otra vez.',
          }, TipoAviso.info);
        } else if (paso == Paso.entregar) {
          resueltas.value = entrega;
        }
        notifyListeners();
      } on ErrorApi catch (error) {
        debugPrint('Todavía no se sabe qué pasó: ${error.estado}');
      }
    }
  }

  @override
  void dispose() {
    _cerrado = true;
    servicios.avisador.removeListener(notifyListeners);
    _porPin?.cancel();
    entregas.dispose();
    disponibles.dispose();
    ganancias.dispose();
    resueltas.dispose();
    super.dispose();
  }
}
