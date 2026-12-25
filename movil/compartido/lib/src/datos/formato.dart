// Montos y fechas como se muestran en toda la app, igual que en frontend/src/compartido/utilidades/formato.js.
// Las horas son siempre las de Ecuador, esté donde esté el celular: UTC-5 todo el año.

const _meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const _dias = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/// El reloj, para que las pruebas pongan la hora.
DateTime Function() ahora = DateTime.now;

/// Un número que puede venir como texto, como los montos del servidor.
double numero(Object? valor) => switch (valor) {
  final num n => n.toDouble(),
  final String t => double.tryParse(t) ?? 0,
  _ => 0,
};

/// "$4.50", o "−$4.50".
String dinero(Object? valor) {
  final n = numero(valor);
  final texto = n.abs().toStringAsFixed(2);
  return '${n < 0 && texto != '0.00' ? '−' : ''}\$$texto';
}

DateTime? fecha(Object? valor) => switch (valor) {
  final DateTime d => d,
  final String t => DateTime.tryParse(t),
  _ => null,
};

DateTime _enEcuador(DateTime f) => f.toUtc().subtract(const Duration(hours: 5));
String _dos(int n) => n.toString().padLeft(2, '0');

/// "15:30"
String hora(Object? valor) {
  final f = fecha(valor);
  if (f == null) return '';
  final e = _enEcuador(f);
  return '${_dos(e.hour)}:${_dos(e.minute)}';
}

/// "24 dic 2026"
String fechaCorta(Object? valor) {
  final f = fecha(valor);
  if (f == null) return '';
  final e = _enEcuador(f);
  return '${e.day} ${_meses[e.month - 1].substring(0, 3)} ${e.year}';
}

/// "24 de diciembre de 2026"
String fechaLarga(Object? valor) {
  final f = fecha(valor);
  if (f == null) return '';
  final e = _enEcuador(f);
  return '${e.day} de ${_meses[e.month - 1]} de ${e.year}';
}

/// "jueves, 24 de diciembre"
String diaLargo(Object? valor) {
  final f = fecha(valor);
  if (f == null) return '';
  final e = _enEcuador(f);
  return '${_dias[e.weekday - 1]}, ${e.day} de ${_meses[e.month - 1]}';
}

/// "hoy", "mañana" o "jueves, 12 de marzo".
String dia(Object? valor) {
  final f = fecha(valor);
  if (f == null) return '';
  final e = _enEcuador(f);
  for (final (i, nombre) in const ['hoy', 'mañana'].indexed) {
    final d = _enEcuador(ahora().add(Duration(days: i)));
    if (d.year == e.year && d.month == e.month && d.day == e.day) return nombre;
  }
  return diaLargo(f);
}

/// "hoy a las 15:30"
String diaYHora(Object? valor) => fecha(valor) == null ? '' : '${dia(valor)} a las ${hora(valor)}';

/// "24 dic 2026, 15:30"
String fechaYHora(Object? valor) => fecha(valor) == null ? '' : '${fechaCorta(valor)}, ${hora(valor)}';

/// Un día suelto, como "2026-12-24": al mediodía de Ecuador nunca se corre a otro.
String deDia(String dia) => diaLargo('${dia}T12:00:00-05:00');

String haceCuanto(Object? valor) {
  final f = fecha(valor);
  if (f == null) return '';
  final segundos = ahora().difference(f).inSeconds;
  if (segundos < 60) return 'Hace un momento';
  if (segundos < 3600) return 'Hace ${segundos ~/ 60} min';
  if (segundos < 86400) return 'Hace ${segundos ~/ 3600} h';
  final dias = segundos ~/ 86400;
  return 'Hace $dias ${dias == 1 ? 'día' : 'días'}';
}

String mayuscula(String texto) => texto.isEmpty ? texto : texto[0].toUpperCase() + texto.substring(1);
String cuantos(int n, String uno, String varios) => '$n ${n == 1 ? uno : varios}';

/// "#8B21EC53"
String numeroDe(String id) => '#${(id.length > 8 ? id.substring(0, 8) : id).toUpperCase()}';
