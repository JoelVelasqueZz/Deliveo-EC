import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Lo que se guarda en el celular, cifrado por Android: la sesión y la última copia de lo que se está haciendo.
abstract interface class Almacen {
  Future<String?> leer(String clave);
  Future<void> guardar(String clave, String valor);
  Future<void> borrar(String clave);
  Future<void> borrarTodo();
}

class AlmacenCifrado implements Almacen {
  final _caja = const FlutterSecureStorage();

  @override
  Future<String?> leer(String clave) => _caja.read(key: clave);
  @override
  Future<void> guardar(String clave, String valor) => _caja.write(key: clave, value: valor);
  @override
  Future<void> borrar(String clave) => _caja.delete(key: clave);
  @override
  Future<void> borrarTodo() => _caja.deleteAll();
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
  Future<void> borrarTodo() async => datos.clear();
}
