import 'dart:async';
import 'dart:convert';

import 'package:compartido/compartido.dart';
import 'package:flutter/foundation.dart';

import 'carrito.dart';
import 'menu.dart';

/// Lo que costaría el pedido, tal como se cobrará.
class Cotizacion {
  Cotizacion(Datos d)
    : subtotal = numero(d['subtotal']),
      descuento = numero(d['discount']),
      tasa = numero(d['tax_rate']),
      iva = numero(d['tax']),
      envio = numero(d['delivery_fee']),
      propina = numero(d['tip']),
      total = numero(d['total']),
      minutos = numero(d['estimated_minutes']).toInt(),
      sePuede = d['can_order'] == true,
      motivo = '${d['reason'] ?? ''}',
      errorCupon = d['coupon_error'] as String?,
      cupon = (d['coupon'] as Map?)?['id'] as String?,
      codigoCupon = '${(d['coupon'] as Map?)?['code'] ?? ''}',
      envioGratis = (d['coupon'] as Map?)?['free_shipping'] == true,
      minimo = numero((d['restaurant'] as Map)['min_order']),
      envioNormal = numero((d['restaurant'] as Map)['delivery_fee']),
      local = [(d['restaurant'] as Map)['address'], (d['restaurant'] as Map)['city']].where((x) => x != null && x != '').join(', '),
      platos = lista(d['items'], (i) => (id: '${i['product_id']}', precio: numero(i['price']), extras: lista(i['extras'], Extra.de)));

  final double subtotal;
  final double descuento;
  final double tasa;
  final double iva;
  final double envio;
  final double propina;
  final double total;
  final int minutos;
  final bool sePuede;
  final String motivo;
  final String? errorCupon;
  final String? cupon;
  final String codigoCupon;
  final bool envioGratis;
  final double minimo;
  final double envioNormal;

  /// La dirección del restaurante, para el retiro.
  final String local;
  final List<({String id, double precio, List<Extra> extras})> platos;

  /// Lo que falta es solo la hora: el monto alcanza, pero ahora no recibe pedidos.
  bool get faltaHora => !sePuede && subtotal >= minimo;
}

/// Le pregunta el total al servidor cada vez que cambia el carrito o una opción. Aquí no se suma nada.
/// Mientras pregunta conserva el anterior y "calculando" es verdadero.
class Cotizador extends ChangeNotifier {
  Cotizador(this._api, this._carrito) {
    _carrito.addListener(refrescar);
    refrescar();
  }

  final Api _api;
  final Carrito _carrito;
  Datos _opciones = const {};
  Cotizacion? actual;
  Object? error;
  List<String> agotados = const [];
  List<CambioDePrecio> cambios = const [];
  bool calculando = false;
  Timer? _espera;
  String? _clave;
  int _turno = 0;

  void con(Datos opciones) {
    if (jsonEncode(opciones) == jsonEncode(_opciones)) return;
    _opciones = opciones;
    refrescar();
  }

  void refrescar() {
    _espera?.cancel();
    if (_carrito.vacio) return;
    calculando = true;
    _espera = Timer(const Duration(milliseconds: 150), _pedir);
    notifyListeners();
  }

  /// Como "refrescar", pero sin esperar y avisando cuando ya se sabe.
  Future<void> ahoraMismo() async {
    _espera?.cancel();
    if (_carrito.vacio) return;
    calculando = true;
    notifyListeners();
    await _pedir();
  }

  Future<void> _pedir() async {
    final turno = ++_turno;
    final cuerpo = {'items': _carrito.pedido, ..._opciones};
    try {
      final d = await _api.post('/orders/quote', cuerpo);
      if (turno != _turno) return;
      actual = Cotizacion((d['quote'] as Map).cast());
      error = null;
      agotados = const [];
      calculando = false;
      final clave = jsonEncode(cuerpo['items']);
      if (clave != _clave) cambios = const [];
      _clave = clave;
      final nuevos = _carrito.ajustar(actual!.platos);
      if (nuevos.isNotEmpty) cambios = nuevos;
    } on ErrorApi catch (e) {
      if (turno != _turno) return;
      error = e;
      actual = null;
      agotados = [for (final id in (e.datos['unavailable'] as List? ?? const [])) '$id'];
      calculando = false;
    }
    notifyListeners();
  }

  @override
  void dispose() {
    _turno = -1;
    _espera?.cancel();
    _carrito.removeListener(refrescar);
    super.dispose();
  }
}
