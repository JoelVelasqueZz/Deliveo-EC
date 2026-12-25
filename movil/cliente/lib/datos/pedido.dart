import 'package:compartido/compartido.dart';

import 'menu.dart';

/// Los estados en los que se puede filtrar, con el nombre que ve el cliente.
const estados = {
  'pending': 'Pendiente de pago',
  'scheduled': 'Programado',
  'placed': 'Esperando al restaurante',
  'preparing': 'En preparación',
  'ready': 'Listo',
  'delivering': 'En camino',
  'delivered': 'Entregado',
  'cancelled': 'Cancelado',
};

const _orden = ['pending', 'scheduled', 'placed', 'confirmed', 'preparing', 'ready', 'delivering', 'delivered'];

enum MetodoPago {
  efectivo('cash', Trazo.efectivo, 'Efectivo'),
  tarjeta('card', Trazo.tarjeta, 'Tarjeta'),
  transferencia('transfer', Trazo.banco, 'Transferencia');

  const MetodoPago(this.valor, this.icono, this.nombre);
  final String valor;
  final Trazo icono;
  final String nombre;
}

enum FormaEntrega {
  mano('hand', Trazo.mano, 'En mano', 'Le dictas un PIN al repartidor'),
  afuera('outside', Trazo.casa, 'Afuera', 'Sales a recibirlo, con PIN'),
  puerta('door', Trazo.puerta, 'Dejar en la puerta', 'Sin PIN. Solo si pagas antes');

  const FormaEntrega(this.valor, this.icono, this.nombre, this.detalle);
  final String valor;
  final Trazo icono;
  final String nombre;
  final String detalle;
}

const problemas = {'missing': 'Faltó algo', 'wrong': 'Llegó algo distinto', 'quality': 'Vino en mal estado', 'other': 'Otro problema'};

/// Un plato de un pedido ya hecho.
class PlatoPedido {
  PlatoPedido(Datos d)
    : id = d['product_id'] as String?,
      nombre = '${d['product_name'] ?? ''}',
      cantidad = numero(d['quantity']).toInt(),
      unidad = numero(d['unit_price']),
      subtotal = numero(d['subtotal']),
      extras = lista(d['extras'], Extra.de);

  final String? id;
  final String nombre;
  final int cantidad;
  final double unidad;
  final double subtotal;
  final List<Extra> extras;
}

class Reclamo {
  Reclamo(Datos d)
    : problema = problemas['${d['type']}'] ?? 'Otro problema',
      descripcion = '${d['description'] ?? ''}',
      conFoto = d['has_photo'] == true,
      estado = '${d['status']}',
      respuesta = '${d['resolution'] ?? ''}',
      creado = d['created_at'],
      cupon = d['coupon_code'] as String?,
      monto = numero(d['coupon_amount']),
      hasta = d['coupon_valid_until'];

  final String problema;
  final String descripcion;
  final bool conFoto;
  final String estado;
  final String respuesta;
  final Object? creado;
  final String? cupon;
  final double monto;
  final Object? hasta;

  (String, Tono) get insignia => switch (estado) {
    'approved' => ('Aprobado', Tono.bien),
    'rejected' => ('Rechazado', Tono.mal),
    _ => ('En revisión', Tono.pide),
  };
}

class Pedido {
  Pedido(this.d)
    : id = '${d['id']}',
      estado = '${d['status']}',
      restaurante = '${d['restaurant_id'] ?? ''}',
      restauranteNombre = '${d['restaurant_name'] ?? ''}',
      retiro = d['fulfillment'] == 'pickup',
      anterior = d['fulfillment'] == null,
      programado = fecha(d['scheduled_for']),
      total = numero(d['total']),
      propina = numero(d['tip_amount']),
      propinaPosterior = numero(d['tip_after_amount']),
      metodo = MetodoPago.values.where((m) => m.valor == d['payment_method']).firstOrNull,
      forma = FormaEntrega.values.where((f) => f.valor == d['delivery_option']).firstOrNull,
      pago = '${d['payment_status'] ?? ''}',
      conComprobante = d['has_receipt'] == true,
      pin = '${d['delivery_pin'] ?? ''}',
      pinBloqueado = d['pin_blocked'] == true,
      repartidor = '${d['delivery_person_name'] ?? ''}',
      telefonoRepartidor = '${d['delivery_person_phone'] ?? ''}',
      platos = d['items'] == null ? null : lista(d['items'], PlatoPedido.new),
      resena = d['review'] == null ? null : Resena((d['review'] as Map).cast()),
      reclamo = d['issue'] == null ? null : Reclamo((d['issue'] as Map).cast());

  /// Lo que mandó el servidor: montos y fechas que solo se muestran.
  final Datos d;
  final String id;
  final String estado;
  final String restaurante;
  final String restauranteNombre;
  final bool retiro;

  /// Hecho antes de que hubiera varios restaurantes.
  final bool anterior;
  final DateTime? programado;
  final double total;
  final double propina;
  final double propinaPosterior;
  final MetodoPago? metodo;
  final FormaEntrega? forma;
  final String pago;
  final bool conComprobante;
  final String pin;
  final bool pinBloqueado;
  final String repartidor;
  final String telefonoRepartidor;

  /// Nulo si solo se conoce por la lista de pedidos, que no trae los platos.
  final List<PlatoPedido>? platos;
  final Resena? resena;
  final Reclamo? reclamo;

  static List<Pedido> de(Datos d) => lista(d['orders'], Pedido.new);

  String get numeroCorto => numeroDe(id);
  bool get terminado => entregado || cancelado;
  bool get entregado => estado == 'delivered';
  bool get cancelado => estado == 'cancelled';
  bool get enCamino => estado == 'delivering';
  DateTime? get entregadoEl => fecha(d['delivered_at']);

  /// Mientras el restaurante no lo acepte, cancelar es gratis.
  bool get sePuedeCancelar => ['pending', 'scheduled', 'placed'].contains(estado) || (anterior && estado == 'confirmed');
  bool get conPin => pin.isNotEmpty && ['preparing', 'ready', 'delivering'].contains(estado);

  /// El momento de dictarlo: ya viene, o ya se puede ir a retirar.
  bool get tocaPin => conPin && (enCamino || (retiro && estado == 'ready'));
  bool get enRevision => estado == 'pending' && conComprobante;
  bool get faltaPagar => estado == 'pending' && !['completed', 'refunded'].contains(pago) && !(programado?.isBefore(ahora()) ?? false);

  /// Lo primero que se quiere saber, dicho como lo diría una persona.
  String get titular => enRevision
      ? 'Revisando tu pago'
      : switch (estado) {
          'pending' => 'Falta el pago',
          'scheduled' => 'Tu pedido está programado',
          'placed' => 'Esperando al restaurante',
          'confirmed' => 'Pedido confirmado',
          'preparing' => 'Lo están preparando',
          'ready' => 'Ya está listo',
          'delivering' => 'Va en camino',
          'delivered' => 'Pedido entregado',
          'cancelled' => 'Pedido cancelado',
          _ => 'Tu pedido',
        };

  String get estadoCorto => estados[estado] ?? (estado == 'confirmed' ? 'Confirmado' : estado);

  /// Cuándo llega o cuándo estará listo. Nulo si todavía no se sabe.
  DateTime? get llega => programado == null && ['preparing', 'ready', 'delivering'].contains(estado) && d['estimated_delivery'] != null
      ? fecha(retiro ? d['estimated_ready_at'] : d['estimated_delivery'])
      : null;

  /// "Llega hoy a las 15:30", para una línea.
  String? get cuando => programado != null && !terminado
      ? 'Para ${diaYHora(programado)}'
      : llega == null
      ? null
      : '${retiro ? 'Listo' : 'Llega'} ${diaYHora(llega)}';

  FiloComanda get filo => switch (estado) {
    'pending' || 'placed' || 'confirmed' => FiloComanda.nueva,
    'preparing' || 'delivering' => FiloComanda.activa,
    'ready' => FiloComanda.lista,
    _ => FiloComanda.quieta,
  };

  Trazo get icono => switch (estado) {
    'pending' => Trazo.reloj,
    'scheduled' => Trazo.calendario,
    'placed' || 'confirmed' => Trazo.tienda,
    'preparing' => Trazo.cocina,
    'ready' => Trazo.paquete,
    'delivering' => Trazo.moto,
    _ => Trazo.listo,
  };

  String get direccion => retiro
      ? [restauranteNombre, d['restaurant_address']].where((x) => x != null && x != '').join(', ')
      : [d['street'], d['city'], d['postal_code']].where((x) => x != null && x != '').join(', ');
  String get referencia => '${d['reference'] ?? ''}';
  String get instrucciones => '${d['delivery_instructions'] ?? ''}';
  String get nota => '${d['special_instructions'] ?? ''}';

  String? get estadoPago => switch (pago) {
    'completed' => 'pagado',
    'refunded' => 'reembolsado',
    'refund_pending' => 'devolución pendiente',
    'refund_review' => 'devolución por revisar',
    'not_received' => 'el dinero no llegó',
    _ when cancelado => 'no se cobró',
    _ when metodo == MetodoPago.efectivo => entregado ? 'pagado' : 'se paga al recibir',
    _ when estado == 'pending' => conComprobante ? 'pago en revisión' : 'pendiente de pago',
    _ => null, // pedidos antiguos: no consta
  };
  String get textoPago => [metodo?.nombre ?? 'Pago en línea', ?estadoPago].join(', ');

  /// Quién lo canceló y por qué, si consta.
  String? get porQueSeCancelo {
    final quien = d['cancelled_by'];
    final motivo = '${d['cancel_reason'] ?? ''}';
    if (!cancelado || (quien == null && motivo.isEmpty)) return null;
    final nombre =
        const {'customer': 'Lo cancelaste tú', 'restaurant': 'Lo canceló el restaurante', 'admin': 'Lo canceló el administrador'}[quien] ??
        'Lo canceló el sistema';
    final dinero = ['refunded', 'refund_pending'].contains(pago) ? ' Tu dinero se devuelve completo.' : '';
    return '$nombre${motivo.isEmpty ? '' : ': ${motivo.replaceFirst(RegExp(r'\.$'), '')}'}.$dinero';
  }

  /// Las etapas a la vista y en cuál va. Nulo si todavía no llega a la cocina, o si ya no llegará.
  ({List<String> nombres, int actual})? get avance {
    if (['pending', 'scheduled', 'cancelled'].contains(estado)) return null;
    final etapas = [
      ('placed', 'Recibido'),
      ('preparing', 'En cocina'),
      ('ready', 'Listo'),
      if (!retiro) ('delivering', 'En camino'),
      ('delivered', retiro ? 'Retirado' : 'Entregado'),
    ];
    final voy = _orden.indexOf(estado);
    return (nombres: [for (final e in etapas) e.$2], actual: etapas.lastIndexWhere((e) => _orden.indexOf(e.$1) <= voy));
  }

  /// Lo que ha pasado y lo que falta: título, si ya ocurrió y cuándo.
  List<({String titulo, bool hecho, String cuando})> get historia {
    final voy = _orden.indexOf(estado);
    final creado = d['created_at'];
    String cuando(Object? f) => f != null && fechaCorta(f) == fechaCorta(creado) ? hora(f) : fechaYHora(f);
    final pasos = <(String, String, Object?, String?)>[
      ('pending', 'Hiciste el pedido', creado, null),
      if (anterior)
        ('confirmed', 'Pedido confirmado', d['confirmed_at'], null)
      else ...[
        if (metodo == MetodoPago.tarjeta || metodo == MetodoPago.transferencia) ('scheduled', 'Pago aprobado', d['payment_confirmed_at'], null),
        if (programado != null) ('scheduled', 'Programado', null, 'Para ${diaYHora(programado)}'),
        ('placed', 'Lo recibió el restaurante', d['placed_at'], null),
      ],
      ('preparing', 'En preparación', d['preparing_at'], null),
      ('ready', retiro ? 'Listo para retirar' : 'Listo para recoger', d['ready_at'], null),
      if (!retiro) ('delivering', 'En camino', d['picked_up_at'], null),
      ('delivered', 'Entregado', d['delivered_at'], null),
    ];
    return [
      for (final (e, titulo, f, texto) in pasos)
        if (!cancelado || f != null) (titulo: titulo, hecho: cancelado || _orden.indexOf(e) <= voy, cuando: texto ?? cuando(f)),
      if (cancelado) (titulo: 'Cancelado', hecho: true, cuando: cuando(d['updated_at'])),
    ];
  }

  static const diasParaPropina = 7;
  static const horasParaReclamar = 48;

  bool _hace(Duration plazo) => entregadoEl != null && ahora().difference(entregadoEl!) < plazo;
  bool get puedeDarPropina =>
      entregado && d['fulfillment'] == 'delivery' && propina == 0 && propinaPosterior == 0 && _hace(const Duration(days: diasParaPropina));
  DateTime? get reclamarHasta => entregadoEl?.add(const Duration(hours: horasParaReclamar));
  bool get puedeReclamar => entregado && reclamo == null && _hace(const Duration(hours: horasParaReclamar));
}
