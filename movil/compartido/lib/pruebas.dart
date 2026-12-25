/// Lo que comparten las pruebas de las tres carpetas. Las apps no lo usan.
library;

import 'package:flutter/widgets.dart';

import 'src/datos/telefono.dart';

/// Como lo hace Android: pasa por todos los estados del camino.
void minimizar() =>
    [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused].forEach(WidgetsBinding.instance.handleAppLifecycleStateChanged);
void volver() =>
    [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed].forEach(WidgetsBinding.instance.handleAppLifecycleStateChanged);

/// Un teléfono que anota lo que la app le pide.
class TelefonoDePrueba implements Telefono {
  TelefonoDePrueba({this.permiso = true, this.acepta = true});

  /// Si los avisos están permitidos, y qué contesta la persona cuando se le preguntan.
  bool permiso;
  bool acepta;

  /// Los avisos a la vista: identificador, título, texto y carga.
  final avisos = <(int, String, String, String)>[];
  (String, String)? fijo;
  void Function(String carga)? tocar;

  @override
  Future<void> preparar(void Function(String carga) alTocar) async => tocar = alTocar;
  @override
  Future<bool> permitido() async => permiso;
  @override
  Future<bool> pedirPermiso() async => permiso = acepta;

  @override
  Future<void> mostrar({required int id, required String titulo, required String texto, required String carga}) async {
    avisos
      ..removeWhere((a) => a.$1 == id)
      ..add((id, titulo, texto, carga));
  }

  @override
  Future<void> quitar(int id) async => avisos.removeWhere((a) => a.$1 == id);
  @override
  Future<void> quitarTodos() async => avisos.clear();

  @override
  Future<bool> seguir(String titulo, String texto) async {
    fijo = (titulo, texto);
    return true;
  }

  @override
  Future<void> dejarDeSeguir() async => fijo = null;
}
