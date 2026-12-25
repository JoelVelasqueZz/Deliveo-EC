import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'api.dart';
import 'en_vivo.dart';
import 'formato.dart';

/// Los datos de una pantalla: los pide, los vuelve a pedir cuando algo cambia y recuerda los últimos buenos.
class Cargador<T> extends ChangeNotifier {
  Cargador({
    required this.pedir,
    required this.leer,
    this.enVivo,
    this.interesa,
    this.deAvisos = false,
    this.api,
    this.copia,
    this.respaldo = const Duration(seconds: 60),
    this.alCargar,
  });

  final Future<Datos> Function() pedir;
  final T Function(Datos datos) leer;
  final EnVivo? enVivo;

  /// Qué avisos en vivo tocan esta pantalla. Sin él, todos.
  final bool Function(Evento evento)? interesa;

  /// La campana: atiende las notificaciones nuevas y nada más. Las demás pantallas, al revés.
  final bool deAvisos;

  /// Con "api" y "copia", la última respuesta queda guardada y cifrada para verla sin conexión.
  final Api? api;
  final String? copia;

  /// Por si la conexión en vivo falla.
  final Duration respaldo;
  final void Function(T datos)? alCargar;

  /// Sin conexión se vuelve a probar seguido: la pantalla promete cargarse sola en cuanto vuelva.
  static const sinRed = Duration(seconds: 5);

  T? datos;
  Object? error;

  /// De cuándo son los datos.
  DateTime? actualizado;
  bool cargando = false;

  VoidCallback? _dejar;
  Timer? _cada;
  Timer? _pronto;
  int _turno = 0;
  bool _cerrado = false;

  /// Con la app minimizada solo se carga cuando llega un aviso: preguntar cada poco gastaría batería.
  bool get _alFrente => enVivo?.alFrente ?? true;

  bool get sinConexion => error is SinConexion;

  /// Empieza a cargar y a escuchar.
  Future<void> empezar() async {
    if (_dejar != null || _cerrado) return;
    _dejar = enVivo?.escuchar((evento) {
      if (evento == null || (evento.esAviso == deAvisos && (interesa?.call(evento) ?? true))) _enBreve();
    });
    _cada = Timer.periodic(respaldo, (_) => _alFrente ? cargar() : null);
    if (copia != null) await _leerCopia();
    await cargar();
  }

  /// Varios avisos seguidos son una sola petición.
  void _enBreve() {
    _pronto?.cancel();
    _pronto = Timer(const Duration(milliseconds: 150), cargar);
  }

  Future<void> cargar() async {
    if (_cerrado) return;
    final turno = ++_turno;
    cargando = true;
    try {
      final respuesta = await pedir();
      if (_cerrado || turno != _turno) return; // hay una más nueva en camino
      datos = leer(respuesta);
      error = null;
      actualizado = ahora();
      if (copia != null) unawaited(_guardarCopia(respuesta));
      alCargar?.call(datos as T);
    } catch (e) {
      if (_cerrado || turno != _turno) return;
      if (e is! ErrorApi) debugPrint('Respuesta inesperada: $e');
      error = e;
      if (sinConexion && _cada != null && _alFrente) {
        _pronto?.cancel();
        _pronto = Timer(sinRed, cargar);
      }
    }
    cargando = false;
    notifyListeners();
  }

  /// Cambia los datos aquí mismo, sin esperar a pedirlos de nuevo.
  void poner(T nuevos) {
    datos = nuevos;
    notifyListeners();
  }

  Future<void> _guardarCopia(Datos respuesta) async {
    final usuario = api?.usuario?.id;
    if (usuario == null) return;
    await api!.almacen.guardar(copia!, jsonEncode({'usuario': usuario, 'fecha': ahora().toIso8601String(), 'datos': respuesta}));
  }

  Future<void> _leerCopia() async {
    try {
      final texto = await api!.almacen.leer(copia!);
      if (texto == null || datos != null || _cerrado) return;
      final guardado = jsonDecode(texto) as Datos;
      if (guardado['usuario'] != api!.usuario?.id) return;
      datos = leer(guardado['datos'] as Datos);
      actualizado = fecha(guardado['fecha']);
      notifyListeners();
    } catch (e) {
      debugPrint('Copia ilegible: ${e.runtimeType}');
    }
  }

  @override
  void dispose() {
    _cerrado = true;
    _dejar?.call();
    _cada?.cancel();
    _pronto?.cancel();
    super.dispose();
  }
}
