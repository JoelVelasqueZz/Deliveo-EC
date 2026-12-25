import 'package:compartido/compartido.dart';

/// Lo ganado y el efectivo que todavía tiene encima.
class Ganancias {
  Ganancias(Datos d)
    : _g = (d['earnings'] as Map).cast(),
      dias = [for (final x in (d['days'] as List? ?? const [])) (x as Map).cast<String, dynamic>()],
      porEntregar = numero((d['cash'] as Map)['owed']),
      enEfectivo = [for (final x in ((d['cash'] as Map)['orders'] as List? ?? const [])) (x as Map).cast<String, dynamic>()],
      recibos = [for (final x in (d['receipts'] as List? ?? const [])) (x as Map).cast<String, dynamic>()],
      calificacion = numero((d['rating'] as Map)['average']),
      calificaron = numero((d['rating'] as Map)['total']).toInt();

  final Datos _g;
  final List<Datos> dias;
  final double porEntregar;
  final List<Datos> enEfectivo;
  final List<Datos> recibos;
  final double calificacion;
  final int calificaron;

  double get hoy => numero(_g['today']);
  double get semana => numero(_g['week']);
  double get total => numero(_g['total']);
  double get envios => numero(_g['fees']);
  double get propinas => numero(_g['tips']);
  int get entregas => numero(_g['deliveries']).toInt();
}
