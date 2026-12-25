import 'package:compartido/compartido.dart';

/// Cómo quiere recibirlo el cliente. Los nombres son los de la web.
enum Forma {
  mano('En mano', 'Entrégalo en mano', Trazo.mano),
  afuera('Afuera', 'Afuera: el cliente sale a recibirlo', Trazo.casa),
  puerta('Dejar en la puerta', 'Déjalo en la puerta', Trazo.puerta);

  const Forma(this.nombre, this.indicacion, this.icono);
  final String nombre;

  /// Lo que hay que hacer al llegar.
  final String indicacion;
  final Trazo icono;

  static Forma? de(Object? valor) => switch (valor) {
    'hand' => mano,
    'outside' => afuera,
    'door' => puerta,
    _ => null,
  };
}

/// Un pedido como lo ve quien lo lleva.
class Entrega {
  Entrega(Datos d)
    : id = '${d['id']}',
      enCamino = d['status'] == 'delivering',
      local = _texto(d['restaurant_name']) ?? 'El local',
      direccionLocal = _texto(d['restaurant_address']),
      calle = '${d['street'] ?? ''}',
      ciudad = '${d['city'] ?? ''}',
      referencia = _texto(d['reference']),
      forma = Forma.de(d['delivery_option']),
      instrucciones = _texto(d['delivery_instructions']),
      programado = fecha(d['scheduled_for']),
      cobrar = d['payment_method'] == 'cash' ? numero(d['collect_amount'] ?? d['total']) : null,
      pagadoCon = switch (d['payment_method']) {
        'transfer' => 'transferencia',
        'card' => 'tarjeta',
        _ => 'en línea',
      },
      gana = d['earnings'] == null ? null : numero(d['earnings']),
      envio = numero(d['courier_fee']),
      propina = numero(d['tip_amount']),
      conPin = d['needs_pin'] == true,
      pinBloqueado = d['pin_blocked'] == true,
      espera = numero(d['minutes_waiting']).floor(),
      cliente = _texto(d['customer_name']),
      telefono = _texto(d['customer_phone']);

  static String? _texto(Object? valor) {
    final t = '${valor ?? ''}'.trim();
    return t.isEmpty ? null : t;
  }

  final String id;

  /// Ya lo recogió. Si no, está esperando en el local.
  final bool enCamino;
  final String local;
  final String? direccionLocal;
  final String calle;
  final String ciudad;
  final String? referencia;
  final Forma? forma;
  final String? instrucciones;
  final DateTime? programado;

  /// Lo que se cobra en efectivo. Nulo si ya está pagado.
  final double? cobrar;
  final String pagadoCon;
  final double? gana;
  final double envio;
  final double propina;
  final bool conPin;
  final bool pinBloqueado;

  /// Minutos que lleva listo.
  final int espera;
  final String? cliente;
  final String? telefono;

  String get numeroCorto => numeroDe(id);
  String get destino => ciudad.isEmpty ? calle : '$calle, $ciudad';
  String get pago => cobrar == null ? 'Ya pagado ($pagadoCon)' : 'Cobrar ${dinero(cobrar)} en efectivo';

  Uri get mapaDelDestino => _mapa(destino);
  Uri get mapaDelLocal => _mapa(direccionLocal == null ? local : '$local, $direccionLocal');
  static Uri _mapa(String lugar) => Uri.https('www.google.com', '/maps/search/', {'api': '1', 'query': lugar});

  static List<Entrega> lista(Datos d, String campo) => [for (final o in (d[campo] as List? ?? const [])) Entrega((o as Map).cast())];
}
