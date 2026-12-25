import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Lo que se guarda en el celular, cifrado por Android: la sesión y la última copia de lo que se está haciendo.
abstract interface class Almacen {
  Future<String?> leer(String clave);
  Future<void> guardar(String clave, String valor);
  Future<void> borrar(String clave);

  /// Olvida todo menos lo marcado como "visto_": lo que ya se enseñó una vez no se repite al volver a entrar.
  Future<void> borrarTodo();
}

const _visto = 'visto_';

class AlmacenCifrado implements Almacen {
  final _caja = const FlutterSecureStorage();

  @override
  Future<String?> leer(String clave) => _caja.read(key: clave);
  @override
  Future<void> guardar(String clave, String valor) => _caja.write(key: clave, value: valor);
  @override
  Future<void> borrar(String clave) => _caja.delete(key: clave);
  @override
  Future<void> borrarTodo() async {
    for (final clave in (await _caja.readAll()).keys.where((c) => !c.startsWith(_visto))) {
      await _caja.delete(key: clave);
    }
  }
}

/// Solo en memoria, para las pruebas.
class AlmacenEnMemoria implements Almacen {
  AlmacenEnMemoria([Map<String, String>? datos]) : datos = datos ?? {};

  final Map<String, String> datos;

  @override
  Future<String?> leer(String clave) async => datos[clave];
  @override
  Future<void> guardar(String clave, String valor) async => datos[clave] = valor;
  @override
  Future<void> borrar(String clave) async => datos.remove(clave);
  @override
  Future<void> borrarTodo() async => datos.removeWhere((clave, _) => !clave.startsWith(_visto));
}
