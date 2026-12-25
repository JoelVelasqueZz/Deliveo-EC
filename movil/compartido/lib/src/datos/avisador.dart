import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';

import 'api.dart';
import 'en_vivo.dart';
import 'formato.dart';
import 'servicios.dart';
import 'telefono.dart';

/// Convierte las notificaciones que llegan en avisos del teléfono, y decide cuándo la app sigue conectada al minimizarla.
///
/// Solo avisa de lo que llega mientras la app vive. Con la app cerrada haría falta Firebase: los pasos están en movil/README.md.
class Avisador extends ChangeNotifier with WidgetsBindingObserver {
  Avisador(this.api, this.enVivo, this._telefono) {
    api.alCerrar.add(_olvidar);
    if (_telefono != null) WidgetsBinding.instance.addObserver(this);
  }

  /// Lo que se espera antes de soltar la conexión: el último aviso, "Entregado", llega justo después del cambio.
  static const despedida = Duration(seconds: 20);

  /// Lo que la persona acaba de hacer no hace falta contárselo.
  static const _suyas = {'order_created', 'pin_renewed'};

  final Api api;
  final EnVivo enVivo;
  final Telefono? _telefono;

  bool get disponible => _telefono != null;
  bool _permitido = false;
  bool get permitido => _permitido;

  /// El aviso que se acaba de tocar. La pantalla de inicio lo abre y lo deja en nulo.
  final tocada = ValueNotifier<Notificacion?>(null);

  /// El pedido que se está mirando: de ese no hace falta avisar.
  String? aLaVista;

  DateTime? _ultima; // la más nueva que ya se conoce
  (String, String)? _quiero;
  (String, String)? _puesto;
  bool _aplicando = false;
  Timer? _fin;

  Future<void> empezar() async {
    final t = _telefono;
    if (t == null) return;
    await t.preparar((carga) => tocada.value = Notificacion(jsonDecode(carga) as Datos));
    await _mirarPermiso();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Pudo cambiarlo en los ajustes del teléfono
    if (state == AppLifecycleState.resumed) unawaited(_mirarPermiso());
  }

  Future<void> _mirarPermiso() async => _ponerPermiso(await _telefono!.permitido());

  void _ponerPermiso(bool si) {
    if (si == _permitido) return;
    _permitido = si;
    notifyListeners();
    unawaited(_aplicar());
  }

  Future<bool> pedirPermiso() async {
    final si = await _telefono?.pedirPermiso() ?? false;
    _ponerPermiso(si);
    return si;
  }

  // ---------- Los avisos ----------

  /// Las notificaciones de la campana, cada vez que se cargan. Las que ya estaban al entrar no se repiten.
  void revisar(Bandeja b) {
    final antes = _ultima;
    for (final n in b.lista) {
      final f = fecha(n.creada);
      if (f != null && (_ultima == null || f.isAfter(_ultima!))) _ultima = f;
    }
    _ultima ??= DateTime.fromMillisecondsSinceEpoch(0);
    if (antes == null) return;
    // De la más antigua a la más nueva: de un mismo pedido queda la última
    for (final n in b.lista.reversed) {
      if (n.leida || _suyas.contains(n.tipo) || !(fecha(n.creada)?.isAfter(antes) ?? false)) continue;
      if (enVivo.alFrente && aLaVista != null && n.pedido == aLaVista) continue;
      mostrar(n);
    }
  }

  void mostrar(Notificacion n) {
    if (!_permitido) return;
    // En una línea cabe poco: el número se ve al abrirlo
    final texto = n.texto.replaceFirst(RegExp(r'^Pedido #\w+: '), '');
    unawaited(_telefono!.mostrar(id: _idDe(n.pedido ?? n.id), titulo: n.titulo, texto: texto, carga: jsonEncode(n.datos)));
  }

  void quitar(String pedido) => unawaited(_telefono?.quitar(_idDe(pedido)));

  static int _idDe(String texto) => texto.codeUnits.fold(7, (n, c) => (n * 31 + c) & 0x3fffffff);

  // ---------- Seguir con la app minimizada ----------

  /// Mantiene la conexión al minimizar, con un aviso fijo que lo dice. Sin permiso de avisos no hace nada.
  void seguir(String titulo, String texto) {
    if (_telefono == null) return;
    _fin?.cancel();
    _fin = null;
    _quiero = (titulo, texto);
    unawaited(_aplicar());
  }

  void dejar({bool yaMismo = false}) {
    if (_quiero == null || (_fin != null && !yaMismo)) return;
    _fin?.cancel();
    _fin = Timer(yaMismo ? Duration.zero : despedida, () {
      _fin = null;
      _quiero = null;
      unawaited(_aplicar());
    });
  }

  /// Uno a la vez: poner y quitar el aviso fijo tarda, y los pedidos cambian seguido.
  Future<void> _aplicar() async {
    final t = _telefono;
    if (t == null || _aplicando) return;
    _aplicando = true;
    while (true) {
      final meta = _permitido ? _quiero : null;
      if (meta == _puesto) break;
      if (meta == null) {
        await t.dejarDeSeguir();
      } else if (!await t.seguir(meta.$1, meta.$2)) {
        enVivo.seguirMinimizada = false;
        break;
      }
      _puesto = meta;
      enVivo.seguirMinimizada = meta != null;
    }
    _aplicando = false;
  }

  void _olvidar() {
    _ultima = null;
    aLaVista = null;
    tocada.value = null;
    dejar(yaMismo: true);
    unawaited(_telefono?.quitarTodos());
  }
}
