import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Lo que se guarda en el celular, cifrado por Android: la sesión y la última copia de lo que se está haciendo.
abstract interface class Almacen {
  Future<String?> leer(String clave);
  Future<void> guardar(String clave, String valor);
  Future<void> borrar(String clave);

  /// Olvida lo de la cuenta. Queda lo del celular: a qué servidor llama y lo marcado como "visto_", que no se repite al volver a entrar.
  Future<void> borrarTodo();
}

const claveServidor = 'servidor';
bool _seQueda(String clave) => clave == claveServidor || clave.startsWith('visto_');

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
    for (final clave in (await _caja.readAll()).keys.where((c) => !_seQueda(c))) {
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
  Future<void> borrarTodo() async => datos.removeWhere((clave, _) => !_seQueda(clave));
}
