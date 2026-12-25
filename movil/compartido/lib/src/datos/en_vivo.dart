import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;

import 'api.dart';

/// Lo que avisa el servidor: qué pedido cambió. Los datos se piden aparte. Nulo es "pídelo todo de nuevo".
class Evento {
  const Evento(this.tipo, this.pedido);

  final String tipo;
  final String? pedido;

  /// Una notificación nueva. Solo le importa a la campana.
  bool get esAviso => tipo == 'notice';
}

typedef Oyente = void Function(Evento? evento);

/// Una sola conexión en vivo para toda la app, como frontend/src/compartido/api/en-vivo.js.
/// Se corta al salir de la app y vuelve al regresar, salvo que el Avisador la mantenga despierta.
class EnVivo with WidgetsBindingObserver {
  EnVivo(this.api, {http.Client Function()? cliente, this.primeraEspera = const Duration(seconds: 1), this.silencio = const Duration(seconds: 60)})
    : _nuevoCliente = cliente ?? http.Client.new {
    api.alCerrar.add(_cortar);
    WidgetsBinding.instance.addObserver(this);
  }

  static const _esperaMaxima = Duration(seconds: 30);

  final Api api;
  final http.Client Function() _nuevoCliente;
  final Duration primeraEspera;

  /// El servidor late cada 25 s. Si calla más que esto, la conexión murió sin avisar.
  final Duration silencio;

  final _oyentes = <Oyente>{};
  http.Client? _cliente;
  int _vuelta = 0; // cada conexión nueva deja sin efecto a la anterior
  String? _ultimo;
  bool _alFrente = true;
  bool _seguir = false;

  /// Si la persona está mirando la app.
  bool get alFrente => _alFrente;

  /// Seguir conectada al minimizarla. Solo sirve con el aviso fijo de Android: sin él, el teléfono la duerme.
  set seguirMinimizada(bool si) {
    _seguir = si;
    if (!si && !_alFrente) _cerrarConexion();
  }

  /// Si ahora mismo llegan los avisos. Nulo mientras no se sabe.
  final conectado = ValueNotifier<bool?>(null);

  VoidCallback escuchar(Oyente oyente) {
    _oyentes.add(oyente);
    if (_cliente == null) _abrir();
    return () {
      _oyentes.remove(oyente);
      if (_oyentes.isEmpty) _cortar();
    };
  }

  /// Vuelve a intentarlo ya, sin esperar el turno.
  void reintentar() {
    if (_oyentes.isNotEmpty) _abrir();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && !_alFrente) {
      _alFrente = true;
      if (_oyentes.isNotEmpty) _abrir();
    } else if (state == AppLifecycleState.paused) {
      _alFrente = false;
      if (!_seguir) _cerrarConexion();
    }
  }

  void _cerrarConexion() {
    _vuelta++;
    _cliente?.close();
    _cliente = null;
  }

  void _cortar() {
    _cerrarConexion();
    _ultimo = null; // la próxima puede ser de otra cuenta
    conectado.value = null;
  }

  void _abrir() {
    if (!_alFrente && !_seguir) return;
    _cerrarConexion();
    _cliente = _nuevoCliente();
    unawaited(_mantener(_vuelta, _cliente!));
  }

  void _avisar(Evento? evento) {
    for (final oyente in [..._oyentes]) {
      oyente(evento);
    }
  }

  Future<void> _mantener(int vuelta, http.Client cliente) async {
    var espera = primeraEspera;
    bool vale() => vuelta == _vuelta;
    while (vale()) {
      final token = api.token;
      if (token == null) return;
      final inicio = DateTime.now();
      try {
        final peticion = http.Request('GET', Uri.parse('${api.base}/live'))..headers['Authorization'] = 'Bearer $token';
        if (_ultimo != null) peticion.headers['Last-Event-ID'] = _ultimo!;
        final respuesta = await cliente.send(peticion).timeout(api.espera);
        if (!vale()) return;
        if (respuesta.statusCode == 200) {
          conectado.value = true;
          _avisar(null); // pudo pasar algo mientras no había conexión
          await _leer(respuesta, vale);
          if (DateTime.now().difference(inicio) > const Duration(seconds: 30)) espera = primeraEspera;
        } else {
          unawaited(respuesta.stream.drain<void>().catchError((_) {}));
          if (respuesta.statusCode == 401) {
            if (api.token == token) await api.renovar();
            if (vale()) continue;
          }
          conectado.value = false;
        }
      } on SesionVencida {
        return;
      } catch (error) {
        if (!vale()) return;
        debugPrint('Conexión en vivo interrumpida: ${error.runtimeType}');
        conectado.value = false;
      }
      await Future<void>.delayed(espera);
      espera = espera * 2 > _esperaMaxima ? _esperaMaxima : espera * 2;
    }
  }

  Future<void> _leer(http.StreamedResponse respuesta, bool Function() vale) async {
    var id = _ultimo;
    var datos = '';
    await for (final linea in respuesta.stream.timeout(silencio).transform(utf8.decoder).transform(const LineSplitter())) {
      if (!vale()) return;
      if (linea.startsWith('id: ')) {
        id = linea.substring(4);
      } else if (linea.startsWith('data: ')) {
        datos = linea.substring(6);
      } else if (linea.isEmpty) {
        _ultimo = id;
        if (datos.isEmpty) continue;
        final evento = jsonDecode(datos) as Datos;
        datos = '';
        _avisar(Evento('${evento['type']}', evento['order_id'] as String?));
      }
    }
  }

  void cerrar() {
    _cortar();
    WidgetsBinding.instance.removeObserver(this);
  }
}
