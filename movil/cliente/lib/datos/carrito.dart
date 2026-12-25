import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:compartido/compartido.dart';
import 'package:flutter/foundation.dart';

import 'menu.dart';

class Linea {
  const Linea({required this.clave, required this.id, required this.nombre, required this.precio, this.imagen, this.extras = const [], this.cantidad = 1});

  Linea.de(Datos d)
    : clave = '${d['clave']}',
      id = '${d['id']}',
      nombre = '${d['name']}',
      precio = numero(d['price']),
      imagen = d['image_url'] as String?,
      extras = lista(d['extras'], Extra.de),
      cantidad = numero(d['quantity']).toInt();

  /// Dos líneas del mismo plato con distintos extras son distintas.
  final String clave;
  final String id;
  final String nombre;
  final double precio;
  final String? imagen;
  final List<Extra> extras;
  final int cantidad;

  double get unidad => extras.fold(precio, (suma, e) => suma + e.precio);
  double get total => unidad * cantidad;

  Linea con({int? cantidad, double? precio, List<Extra>? extras}) => Linea(
    clave: clave,
    id: id,
    nombre: nombre,
    imagen: imagen,
    precio: precio ?? this.precio,
    extras: extras ?? this.extras,
    cantidad: cantidad ?? this.cantidad,
  );

  Datos get datos => {
    'clave': clave,
    'id': id,
    'name': nombre,
    'price': precio,
    'image_url': imagen,
    'extras': [for (final e in extras) e.datos],
    'quantity': cantidad,
  };
}

/// Un plato del carrito cuyo precio ya no es el de cuando se agregó.
class CambioDePrecio {
  const CambioDePrecio(this.nombre, this.antes, this.ahora);

  final String nombre;
  final double antes;
  final double ahora;
}

/// Lo que se va a pedir, todo del mismo restaurante. Tiene las reglas de ContextoCarrito.jsx de la web.
class Carrito extends ChangeNotifier {
  Carrito(this._almacen);

  /// El mismo límite que aplica el servidor.
  static const maximo = 50;
  static const _guardado = 'carrito';

  final Almacen _almacen;
  String? _dueno;
  ({String id, String nombre})? restaurante;
  List<Linea> lineas = const [];

  /// Lo último que se intentó pedir, con su identificador. Se guarda con el carrito: si la respuesta se pierde y se vuelve a
  /// intentar más tarde, aunque sea desde otra pantalla, el servidor reconoce el mismo pedido y no crea otro.
  ({String contenido, String identificador})? _intento;

  /// El mismo para el mismo contenido; al cambiar algo del pedido, también cambia.
  String identificadorDe(String contenido) {
    if (_intento?.contenido != contenido) {
      _intento = (contenido: contenido, identificador: _uuid());
      unawaited(_guardar());
    }
    return _intento!.identificador;
  }

  static String _uuid() {
    final azar = Random.secure();
    final b = List.generate(16, (_) => azar.nextInt(256));
    b[6] = b[6] & 0x0f | 0x40;
    b[8] = b[8] & 0x3f | 0x80;
    final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
    return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
  }

  bool get vacio => lineas.isEmpty;
  int get unidades => lineas.fold(0, (n, l) => n + l.cantidad);

  /// Lo que suman los platos. Impuestos, envío y descuentos los dice el servidor.
  double get subtotal => lineas.fold(0, (n, l) => n + l.total);
  int cuantosDe(String plato) => lineas.where((l) => l.id == plato).fold(0, (n, l) => n + l.cantidad);

  Future<void> recuperar() async {
    try {
      final texto = await _almacen.leer(_guardado);
      if (texto == null) return;
      final d = jsonDecode(texto) as Datos;
      final r = d['restaurante'] as Map;
      _dueno = d['dueno'] as String?;
      restaurante = (id: '${r['id']}', nombre: '${r['nombre']}');
      lineas = lista(d['lineas'], Linea.de);
      final i = d['intento'] as Map?;
      _intento = i == null ? null : (contenido: '${i['contenido']}', identificador: '${i['identificador']}');
    } catch (e) {
      debugPrint('Carrito ilegible: ${e.runtimeType}');
      _poner(const []);
    }
  }

  /// El carrito es de quien lo llenó: se vacía al cerrar la sesión o si entra otra persona.
  void deQuien(String? usuario, {required bool cerroSesion}) {
    if (cerroSesion) {
      _dueno = null;
      _poner(const []);
    } else if (usuario != null && _dueno != usuario) {
      final deOtro = _dueno != null;
      _dueno = usuario;
      _poner(deOtro ? const [] : lineas);
    }
  }

  bool esDeOtro(Plato p) => restaurante != null && restaurante!.id != p.restaurante;

  void agregar(Plato p, {int cantidad = 1, List<Extra> extras = const []}) {
    assert(!esDeOtro(p), 'Hay que vaciar el carrito antes');
    final ids = [for (final e in extras) e.id]..sort();
    final clave = [p.id, ...ids].join('+');
    restaurante = (id: p.restaurante, nombre: p.restauranteNombre);
    final ya = lineas.where((l) => l.clave == clave).firstOrNull;
    if (ya != null) return cambiar(clave, ya.cantidad + cantidad);
    _poner([...lineas, Linea(clave: clave, id: p.id, nombre: p.nombre, precio: p.precio, imagen: p.imagen, extras: extras, cantidad: _tope(cantidad))]);
  }

  static int _tope(int n) => n > maximo ? maximo : n;

  /// Con cero se quita.
  void cambiar(String clave, int cantidad) => _poner([
    for (final l in lineas)
      if (l.clave != clave) l else if (cantidad > 0) l.con(cantidad: _tope(cantidad)),
  ]);

  void vaciar() => _poner(const []);

  /// Pone estos platos en lugar de lo que haya. Lo usa "Pedir de nuevo".
  void reemplazar(List<Datos> platos) {
    if (platos.isEmpty) return;
    restaurante = (id: '${platos.first['restaurant_id']}', nombre: '${platos.first['restaurant_name']}');
    _poner([
      for (final (i, d) in platos.indexed)
        Linea.de({
          ...d,
          'clave': '${[d['id'], for (final e in lista(d['extras'], Extra.de)) e.id].join('+')}/$i',
        }),
    ]);
  }

  /// Corrige los precios guardados con los que acaba de dar el servidor. Devuelve los que cambiaron.
  List<CambioDePrecio> ajustar(List<({String id, double precio, List<Extra> extras})> actuales) {
    if (actuales.length != lineas.length || [for (final (i, a) in actuales.indexed) a.id != lineas[i].id].contains(true)) return const [];
    final cambios = <CambioDePrecio>[];
    final nuevas = <Linea>[];
    for (final (i, l) in lineas.indexed) {
      final nueva = l.con(precio: actuales[i].precio, extras: actuales[i].extras);
      final cambio = nueva.unidad.toStringAsFixed(2) != l.unidad.toStringAsFixed(2);
      if (cambio) cambios.add(CambioDePrecio(l.nombre, l.unidad, nueva.unidad));
      nuevas.add(cambio ? nueva : l);
    }
    if (cambios.isNotEmpty) _poner(nuevas);
    return cambios;
  }

  void _poner(List<Linea> nuevas) {
    lineas = nuevas;
    if (nuevas.isEmpty) restaurante = _intento = null;
    unawaited(_guardar());
    notifyListeners();
  }

  Future<void> _guardar() async {
    final r = restaurante;
    if (r == null) return _almacen.borrar(_guardado);
    await _almacen.guardar(
      _guardado,
      jsonEncode({
        'dueno': _dueno,
        'restaurante': {'id': r.id, 'nombre': r.nombre},
        'lineas': [for (final l in lineas) l.datos],
        if (_intento != null) 'intento': {'contenido': _intento!.contenido, 'identificador': _intento!.identificador},
      }),
    );
  }

  /// Como los pide el servidor.
  List<Datos> get pedido => [
    for (final l in lineas)
      {
        'product_id': l.id,
        'quantity': l.cantidad,
        'extras': [for (final e in l.extras) e.id],
      },
  ];
}
