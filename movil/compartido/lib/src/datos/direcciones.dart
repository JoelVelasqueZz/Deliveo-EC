/// A dónde llama la app. Se cambian al compilar: --dart-define=API=http://192.168.1.5:3000/api
abstract final class Direcciones {
  /// El gateway. "localhost" es la computadora: `adb reverse tcp:3000 tcp:3000` trae su puerto al celular.
  static const api = String.fromEnvironment('API', defaultValue: 'http://localhost:3000/api');

  /// La web, que guarda las fotos de los platos y la página para cambiar la contraseña.
  static const web = String.fromEnvironment('WEB', defaultValue: 'http://localhost:5173');
}
