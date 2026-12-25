import 'almacen.dart';

/// A dónde llama la app. Hay dos formas de decidirlo al compilar:
///  - Con dirección fija: --dart-define=API=https://.../api --dart-define=WEB=https://... Sin ellas, la computadora por el cable.
///  - Para el wifi de casa: --dart-define=SERVIDOR=192.168.1.5. Esa se puede cambiar desde la app, porque la IP cambia.
abstract final class Direcciones {
  /// "localhost" es la computadora: movil/conectar.js trae sus puertos al celular.
  static const _api = String.fromEnvironment('API', defaultValue: 'http://localhost:3000/api');
  static const _web = String.fromEnvironment('WEB', defaultValue: 'http://localhost:5173');
  static const _servidor = String.fromEnvironment('SERVIDOR');

  /// La computadora con la que habla, o nulo si la app lleva una dirección fija.
  static String? servidor = _servidor.isEmpty ? null : _servidor;

  /// El gateway.
  static String get api => servidor == null ? _api : apiDe(servidor!);

  /// La web, que guarda las fotos de los platos.
  static String get web => servidor == null ? _web : 'http://$servidor:5173';

  static String apiDe(String servidor) => 'http://$servidor:3000/api';

  /// Lo que se escribió o pegó, "192.168.1.5" o "http://192.168.1.5:5173/", sin nada que sobre. Nulo si no es una dirección.
  static String? limpiar(String texto) {
    final t = texto.trim().toLowerCase();
    final uri = Uri.tryParse(t.contains('://') ? t : 'http://$t');
    final host = uri?.host ?? '';
    final numeros = RegExp(r'^[\d.]+$').hasMatch(host);
    final bien = numeros
        ? host.split('.').length == 4 && host.split('.').every((n) => (int.tryParse(n) ?? 256) < 256)
        : RegExp(r'^[a-z\d]([a-z\d.-]*[a-z\d])?$').hasMatch(host);
    return bien ? host : null;
  }

  /// La última que se eligió en este celular.
  static Future<void> recuperar(Almacen almacen) async {
    if (servidor != null) servidor = await almacen.leer(claveServidor) ?? servidor;
  }

  static Future<void> cambiar(Almacen almacen, String nuevo) async {
    servidor = nuevo;
    await almacen.guardar(claveServidor, nuevo);
  }
}
