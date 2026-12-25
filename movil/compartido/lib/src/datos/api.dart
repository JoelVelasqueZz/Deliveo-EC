import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';

import 'almacen.dart';

typedef Datos = Map<String, dynamic>;

/// Una respuesta que no es la esperada. "mensaje" es el del servidor, listo para mostrarse.
class ErrorApi implements Exception {
  ErrorApi(this.estado, this.mensaje, [this.datos = const {}]);

  final int estado;
  final String? mensaje;
  final Datos datos;

  @override
  String toString() => 'ErrorApi($estado, $mensaje)';
}

/// La petición no llegó, o no se sabe si llegó: sin red, computadora apagada o respuesta que no vuelve.
class SinConexion extends ErrorApi {
  SinConexion() : super(0, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.');
}

/// La sesión terminó: hay que entrar otra vez.
class SesionVencida extends ErrorApi {
  SesionVencida() : super(401, 'Tu sesión venció. Entra de nuevo.');
}

/// Lo que se le dice a la persona cuando algo falla.
String mensajeDe(Object error, String porDefecto) => error is ErrorApi ? (error.mensaje ?? porDefecto) : porDefecto;

class Usuario {
  Usuario(this.datos);

  final Datos datos;

  String get id => '${datos['id']}';
  String get nombre => '${datos['name'] ?? ''}';
  String get correo => '${datos['email'] ?? ''}';
  String get telefono => '${datos['phone'] ?? ''}';
  String get rol => '${datos['role'] ?? ''}';
  Object? get desde => datos['created_at'];
}

/// Las peticiones al gateway y la sesión con la que se hacen.
///
/// Se comporta como frontend/src/compartido/api/api.js: si el token venció se renueva una sola vez, aunque fallen varias
/// peticiones a la vez, y se repiten. Una diferencia: quedarse sin red al renovar no cierra la sesión.
class Api extends ChangeNotifier {
  Api({required this._base, required this.almacen, http.Client? cliente, this.espera = const Duration(seconds: 15)})
    : _cliente = cliente ?? IOClient(HttpClient()..idleTimeout = const Duration(seconds: 3));

  static const _guardada = 'sesion';

  String _base;

  /// El gateway, con "/api" al final.
  String get base => _base;
  set base(String nueva) {
    _base = nueva;
    notifyListeners();
  }

  final Almacen almacen;
  final Duration espera;

  /// Suelta las conexiones quietas a los 3 s: el servidor las cierra a los 5, y usar una ya cerrada parece falta de red.
  final http.Client _cliente;

  String? _token;
  String? _renovacion;
  Usuario? _usuario;
  Future<void>? _renovando;

  Usuario? get usuario => _usuario;
  String? get token => _token;
  bool get haySesion => _usuario != null;

  /// Por qué se cerró la última sesión, para decirlo al entrar.
  String? motivoDeCierre;

  /// Lo que hay que hacer antes de olvidar la sesión, como cerrar la conexión en vivo.
  final alCerrar = <VoidCallback>[];

  /// Recupera la sesión de la última vez. Lo dañado se trata como si no hubiera.
  Future<void> recuperar() async {
    try {
      final texto = await almacen.leer(_guardada);
      if (texto == null) return;
      final datos = jsonDecode(texto) as Datos;
      _token = datos['token'] as String;
      _renovacion = datos['renovacion'] as String;
      _usuario = Usuario(datos['usuario'] as Datos);
    } catch (error) {
      debugPrint('Sesión guardada ilegible: ${error.runtimeType}');
      _token = _renovacion = null;
      _usuario = null;
    }
    notifyListeners();
  }

  Future<void> abrirSesion(Datos datos) async {
    _token = (datos['accessToken'] ?? datos['token']) as String;
    _renovacion = datos['refreshToken'] as String;
    _usuario = Usuario(datos['user'] as Datos);
    motivoDeCierre = null;
    await _guardar();
    notifyListeners();
  }

  Future<void> cambiarUsuario(Datos datos) async {
    _usuario = Usuario({...?_usuario?.datos, ...datos});
    await _guardar();
    notifyListeners();
  }

  Future<void> _guardar() => almacen.guardar(_guardada, jsonEncode({'token': _token, 'renovacion': _renovacion, 'usuario': _usuario?.datos}));

  /// Sale de la cuenta. Avisa al servidor, pero no espera a que haya red para olvidar la sesión.
  Future<void> cerrarSesion({String? motivo}) async {
    final renovacion = _renovacion;
    for (final f in alCerrar) {
      f();
    }
    _token = _renovacion = null;
    _usuario = null;
    motivoDeCierre = motivo;
    notifyListeners();
    await almacen.borrarTodo();
    if (renovacion != null && motivo == null) {
      try {
        await pedir('POST', '/auth/logout', cuerpo: {'refreshToken': renovacion}, sinSesion: true);
      } on ErrorApi catch (error) {
        debugPrint('El servidor no supo del cierre de sesión: ${error.estado}');
      }
    }
  }

  /// Si en esa dirección hay un gateway de Deliveo.
  Future<bool> responde(String otra) async {
    try {
      final r = await _cliente.get(Uri.parse('$otra/').resolve('../health')).timeout(const Duration(seconds: 6));
      return r.statusCode == 200 && r.body.contains('API Gateway');
    } catch (error) {
      debugPrint('$otra no responde: ${error.runtimeType}');
      return false;
    }
  }

  Future<Datos> get(String ruta) => pedir('GET', ruta);
  Future<Datos> post(String ruta, [Object? cuerpo]) => pedir('POST', ruta, cuerpo: cuerpo ?? const <String, dynamic>{});
  Future<Datos> patch(String ruta, [Object? cuerpo]) => pedir('PATCH', ruta, cuerpo: cuerpo ?? const <String, dynamic>{});
  Future<Datos> delete(String ruta) => pedir('DELETE', ruta);

  /// "sinSesion" es para entrar: ahí un 401 significa "datos incorrectos", no "sesión vencida".
  Future<Datos> pedir(String metodo, String ruta, {Object? cuerpo, Uint8List? archivo, String? tipo, bool sinSesion = false}) async {
    final r = await _conSesion(
      (token) => _enviar(metodo, ruta, token, cuerpo: cuerpo, archivo: archivo, tipo: tipo),
      sinSesion: sinSesion,
    );
    return _leer(r);
  }

  /// Un archivo que solo ve su dueño, como la foto de un reclamo.
  Future<Uint8List> bajar(String ruta) async {
    final r = await _conSesion((token) => _enviar('GET', ruta, token));
    if (r.statusCode >= 400) _leer(r);
    return r.bodyBytes;
  }

  Future<http.Response> _conSesion(Future<http.Response> Function(String? token) enviar, {bool sinSesion = false}) async {
    if (sinSesion) return enviar(null);
    final usado = _token;
    final r = await enviar(usado);
    if (r.statusCode != 401 || usado == null) return r;
    if (_token == null) throw SesionVencida(); // se cerró mientras tanto
    if (_token == usado) await renovar();
    return enviar(_token);
  }

  /// Pide otro token. Si ya se está pidiendo, espera a ese.
  Future<void> renovar() => _renovando ??= _renovar().whenComplete(() => _renovando = null);

  Future<void> _renovar() async {
    final renovacion = _renovacion;
    if (renovacion == null) throw SesionVencida();
    final r = await _enviar('POST', '/auth/refresh-token', null, cuerpo: {'refreshToken': renovacion});
    if (_renovacion != renovacion) throw SesionVencida(); // otra cuenta, o ninguna
    if (r.statusCode == 200) {
      final datos = _leer(r);
      _token = datos['accessToken'] as String;
      if (datos['user'] is Map) _usuario = Usuario({...?_usuario?.datos, ...(datos['user'] as Map).cast()});
      await _guardar();
      notifyListeners();
      return;
    }
    // Un servicio caído no es una sesión vencida: se puede volver a intentar
    if (r.statusCode >= 500 || r.statusCode == 429) _leer(r);
    final vencida = SesionVencida();
    await cerrarSesion(motivo: vencida.mensaje);
    throw vencida;
  }

  Future<http.Response> _enviar(String metodo, String ruta, String? token, {Object? cuerpo, Uint8List? archivo, String? tipo}) async {
    final peticion = http.Request(metodo, Uri.parse('$base$ruta'));
    if (token != null) peticion.headers['Authorization'] = 'Bearer $token';
    if (archivo != null) {
      peticion.headers['Content-Type'] = tipo ?? 'application/octet-stream';
      peticion.bodyBytes = archivo;
    } else if (cuerpo != null) {
      peticion.headers['Content-Type'] = 'application/json';
      peticion.body = jsonEncode(cuerpo);
    }
    try {
      final plazo = archivo == null ? espera : espera * 4;
      return await http.Response.fromStream(await _cliente.send(peticion).timeout(plazo)).timeout(plazo);
    } on TimeoutException {
      throw SinConexion();
    } on SocketException {
      throw SinConexion();
    } on http.ClientException {
      throw SinConexion();
    }
  }

  Datos _leer(http.Response r) {
    Object? datos;
    try {
      datos = r.bodyBytes.isEmpty ? null : jsonDecode(utf8.decode(r.bodyBytes));
    } on FormatException {
      datos = null;
    }
    final mapa = datos is Map ? datos.cast<String, dynamic>() : <String, dynamic>{};
    if (r.statusCode < 400) return mapa;
    throw ErrorApi(r.statusCode, mapa['error'] is String ? mapa['error'] as String : null, mapa);
  }
}
