import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:cliente/datos/tienda.dart';
import 'package:cliente/main.dart';
import 'package:compartido/compartido.dart';
import 'package:compartido/pruebas.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// Un servidor que responde como ms2, ms3 y ms4 lo que usa la app del cliente.
class Servidor {
  final hechas = <(String, Datos)>[]; // ("POST /orders", cuerpo)
  final pedidos = <Datos>[];
  final notificaciones = <Datos>[];
  final cupones = <Datos>[];
  final direcciones = <Datos>[
    {
      'id': 'd1',
      'street': 'Av. Inventada 742, edificio Los Ceibos, piso 3',
      'city': 'Guayaquil',
      'reference': 'Frente al parque, junto a la garita',
      'is_default': true,
    },
  ];
  final tarjetas = <Datos>[];
  Datos repetir = {'items': <Object>[], 'missing': <Object>[], 'changed': <Object>[]};
  bool sinRed = false;

  /// Hace esto, pero la respuesta no vuelve. Una vez.
  String? pierde;

  /// Responde este error a esa petición.
  final falla = <String, (int, String)>{};
  final favoritos = <String>[];
  double precioBurger = 7.5;
  bool abierto = true;
  StreamController<List<int>>? vivo;

  Iterable<Datos> cuerpos(String peticion) => hechas.where((h) => h.$1 == peticion).map((h) => h.$2);

  Datos _local(String id, String nombre, String tipo, {bool? abierto}) => {
    'id': id,
    'name': nombre,
    'cuisine': tipo,
    'description': 'Hamburguesas a la parrilla y papas recién hechas para compartir',
    'address': 'Av. de Ejemplo 100 y Calle Primera',
    'city': 'Guayaquil',
    'delivery_fee': '2.50',
    'min_order': '5.00',
    'prep_minutes': 20,
    'rating': '4.6',
    'rating_count': 12,
    'is_open': abierto ?? this.abierto,
    'accepts_orders': abierto ?? this.abierto,
    'reason': (abierto ?? this.abierto) ? null : 'El restaurante está cerrado ahora',
    'opens_at': '2026-12-26T14:00:00Z',
    'always_open': true,
    'hours': [
      for (var d = 0; d < 7; d++) {'day_of_week': d, 'opens': '09:00', 'closes': '22:00'},
    ],
  };

  Datos plato(String id) => {
    'burger': {
      'id': 'burger',
      'name': 'Burger BBQ con doble queso ahumado',
      'description': 'Carne de res 200g, queso ahumado, aros de cebolla, tocino, salsa BBQ',
      'price': precioBurger,
      'preparation_time': 12,
      'calories': 950,
      'is_available': true,
      'has_extras': true,
      'rating': '4.8',
      'rating_count': 6,
    },
    'papas': {'id': 'papas', 'name': 'Papas fritas', 'description': 'Crujientes', 'price': 3.0, 'is_available': true, 'has_extras': false},
    'flan': {'id': 'flan', 'name': 'Flan de la casa', 'description': '', 'price': 2.0, 'is_available': false, 'has_extras': false},
    'rollo': {'id': 'rollo', 'name': 'Rollitos primavera', 'description': 'Con salsa', 'price': 6.0, 'is_available': true, 'has_extras': false},
  }[id]!.cast<String, dynamic>();

  static const _extras = [
    {'id': 'x1', 'name': 'Tocino extra', 'price': '1.25'},
    {'id': 'x2', 'name': 'Queso extra', 'price': '0.75'},
  ];

  Datos pedido(String id, String estado, {Datos mas = const {}}) => {
    'id': '$id${'0' * (8 - id.length)}-0000-4000-8000-000000000000',
    'status': estado,
    'restaurant_id': 'esquina',
    'restaurant_name': 'La Esquina Naranja',
    'restaurant_address': 'Av. de Ejemplo 100, Guayaquil',
    'fulfillment': 'delivery',
    'delivery_option': 'hand',
    'payment_method': 'card',
    'payment_status': estado == 'pending' ? null : 'completed',
    'subtotal': '15.00',
    'tax': '2.25',
    'delivery_fee': '2.50',
    'total': '19.75',
    'street': 'Av. Inventada 742, edificio Los Ceibos, piso 3',
    'city': 'Guayaquil',
    'reference': 'Frente al parque, junto a la garita',
    'created_at': _hace(40),
    'placed_at': _hace(39),
    'estimated_delivery': _hace(-20),
    'estimated_ready_at': _hace(-5),
    'delivery_pin': '4821',
    'delivery_person_name': ['delivering', 'delivered'].contains(estado) ? 'Rafa Reparto' : null,
    'delivery_person_phone': ['delivering', 'delivered'].contains(estado) ? '0991234567' : null,
    'delivered_at': estado == 'delivered' ? _hace(5) : null,
    ...mas,
  };

  static String _hace(int minutos) => DateTime.now().toUtc().subtract(Duration(minutes: minutos)).toIso8601String();

  Datos _completo(Datos p) => {
    'items': [
      {
        'product_id': 'burger',
        'product_name': 'Burger BBQ con doble queso ahumado',
        'quantity': 2,
        'unit_price': '7.50',
        'subtotal': '15.00',
        'extras': <Object>[],
      },
    ],
    ...p,
  };

  static http.Response json(Object datos, [int estado = 200]) =>
      http.Response.bytes(utf8.encode(jsonEncode(datos)), estado, headers: {'content-type': 'application/json'});

  Future<http.StreamedResponse> responder(http.BaseRequest r, http.ByteStream cuerpo) async {
    if (sinRed) throw http.ClientException('sin red');
    final ruta = r.url.path.replaceFirst('/api', '');
    if (ruta == '/live') {
      final c = vivo = StreamController<List<int>>();
      return http.StreamedResponse(c.stream, 200);
    }
    final bytes = await cuerpo.toBytes();
    final esJson = r.headers['Content-Type']?.contains('json') ?? false;
    final datos = esJson && bytes.isNotEmpty ? jsonDecode(utf8.decode(bytes)) as Datos : <String, dynamic>{'bytes': bytes.length};
    final peticion = '${r.method} $ruta';
    if (r.method != 'GET') hechas.add((peticion, datos));
    final mal = falla[peticion];
    final respuesta = mal != null ? json({'error': mal.$2}, mal.$1) : _atender(peticion, datos, r.url.queryParameters);
    if (pierde == peticion) {
      pierde = null;
      throw http.ClientException('se cortó');
    }
    return http.StreamedResponse(Stream.value(respuesta.bodyBytes), respuesta.statusCode, headers: respuesta.headers);
  }

  http.Response _atender(String peticion, Datos c, Map<String, String> q) {
    final partes = peticion.split('/');
    final id = partes.length > 2 ? partes[2] : '';
    final p = pedidos.where((x) => x['id'] == id).firstOrNull;
    switch (peticion) {
      case 'GET /menu/restaurants':
        final todos = [_local('esquina', 'La Esquina Naranja', 'Comida rápida'), _local('palillo', 'Palillo Cometa', 'Asiática', abierto: true)];
        return json({
          'restaurants': [
            for (final r in todos)
              if (q['search'] == null || '${r['name']}'.toLowerCase().contains(q['search']!.toLowerCase()))
                if (q['cuisine'] == null || q['cuisine'] == r['cuisine']) r,
          ],
          'cuisines': ['Asiática', 'Comida rápida'],
        });
      case 'GET /menu/restaurants/esquina':
        return json({
          'restaurant': _local('esquina', 'La Esquina Naranja', 'Comida rápida'),
          'categories': [
            {
              'name': 'Hamburguesas',
              'products': [plato('burger')],
            },
            {
              'name': 'Para acompañar',
              'products': [plato('papas'), plato('flan')],
            },
          ],
        });
      case 'GET /menu/restaurants/palillo':
        return json({
          'restaurant': _local('palillo', 'Palillo Cometa', 'Asiática', abierto: true),
          'categories': [
            {
              'name': 'Entradas',
              'products': [plato('rollo')],
            },
          ],
        });
      case 'GET /menu/restaurants/esquina/schedule':
        return json({
          'days': [
            {
              'times': ['2026-12-26T17:00:00.000Z', '2026-12-26T17:30:00.000Z'],
            },
          ],
        });
      case 'GET /reviews':
        return json({
          'pages': 1,
          'reviews': [
            {'restaurant_rating': 5, 'comment': 'Todo llegó caliente', 'customer_name': 'Ana P.', 'created_at': '2026-12-20T12:00:00Z', 'products': <Object>[]},
          ],
        });
      case 'POST /orders/quote':
        return _cotizar(c);
      case 'POST /coupons/validate':
        final cupon = cupones.where((x) => x['code'] == c['code']).firstOrNull;
        return cupon == null ? json({'error': 'Ese cupón no existe'}, 404) : json({'coupon': cupon});
      case 'GET /coupons/available':
        return json({'coupons': cupones});
      case 'GET /addresses':
        return json({'addresses': direcciones});
      case 'POST /addresses':
        return json({'address': c}, 201);
      case 'GET /cards':
        return json({'cards': tarjetas});
      case 'POST /cards':
        return json({'card': c}, 201);
      case 'GET /orders':
        return json({'orders': pedidos});
      case 'POST /orders':
        // El mismo identificador es el mismo pedido
        final ya = pedidos.where((x) => x['request_id'] == c['request_id']).firstOrNull;
        if (ya != null) return json({'order': ya});
        final nuevo = pedido(
          'n${pedidos.length + 1}',
          c['payment_method'] == 'cash' ? 'placed' : 'pending',
          mas: {'request_id': c['request_id'], 'payment_method': c['payment_method'], 'fulfillment': c['fulfillment'], 'delivery_option': c['delivery_option']},
        );
        pedidos.insert(0, nuevo);
        return json({'order': nuevo}, 201);
      case 'POST /payments':
        final suyo = pedidos.firstWhere((x) => x['id'] == c['order_id']);
        if (c['last_four'] == '0002') return json({'error': 'La tarjeta fue rechazada. Prueba con otra.'}, 400);
        if (c['payment_method'] == 'card') suyo.addAll({'status': 'placed', 'payment_status': 'completed'});
        return json({'success': true}, 201);
      case 'POST /payments/tip':
        pedidos.firstWhere((x) => x['id'] == c['order_id'])['tip_after_amount'] = c['amount'];
        return json({'success': true}, 201);
      case 'GET /favorites':
        // Como el servidor de verdad, que aquí no dice si el plato tiene extras
        return json({
          'favorites': [
            for (final id in favoritos) {...plato(id), 'restaurant_id': 'esquina', 'restaurant_name': 'La Esquina Naranja'}..remove('has_extras'),
          ],
        });
      case 'GET /notifications':
        return json({'notifications': notificaciones, 'unread_count': notificaciones.length});
      case 'POST /auth/login' || 'POST /auth/register':
        return json(sesion, 201);
      case 'POST /auth/logout':
        return json({'success': true});
    }
    if (peticion.startsWith('GET /menu/products/')) {
      return json({
        'product': {
          ...plato(partes.last),
          'restaurant_id': partes.last == 'rollo' ? 'palillo' : 'esquina',
          'restaurant_name': partes.last == 'rollo' ? 'Palillo Cometa' : 'La Esquina Naranja',
          'extras': partes.last == 'burger' ? _extras : <Object>[],
        },
      });
    }
    if (p != null) {
      switch ((peticion.split(' ').first, partes.skip(3).join('/'))) {
        case ('GET', ''):
          return json({'order': _completo(p)});
        case ('GET', 'repeat'):
          return json(repetir);
        case ('PATCH', 'cancel'):
          p.addAll({'status': 'cancelled', 'cancelled_by': 'customer', 'payment_status': 'refunded'});
          return json({'order': p});
        case ('POST', 'pin'):
          p.addAll({'delivery_pin': '7733', 'pin_blocked': false});
          return json({'pin': '7733'});
        case ('POST', 'review'):
          p['review'] = {...c, 'created_at': _hace(0), 'products': <Object>[]};
          return json({'review': c}, 201);
        case ('POST', 'issue'):
          p['issue'] = {...c, 'status': 'open', 'has_photo': false, 'created_at': _hace(0)};
          return json({'issue': c}, 201);
      }
    }
    return json({'error': 'No existe $peticion'}, 404);
  }

  http.Response _cotizar(Datos c) {
    double redondo(double n) => (n * 100).round() / 100;
    final platos = [
      for (final i in c['items'] as List)
        () {
          final d = plato('${(i as Map)['product_id']}');
          final extras = [
            for (final e in _extras)
              if ((i['extras'] as List).contains(e['id'])) e,
          ];
          return {'product_id': i['product_id'], 'price': d['price'], 'extras': extras, 'quantity': i['quantity']};
        }(),
    ];
    final subtotal = platos.fold<double>(
      0,
      (n, i) => n + (numero(i['price']) + (i['extras']! as List).fold<double>(0, (m, e) => m + numero((e as Map)['price']))) * numero(i['quantity']),
    );
    final retiro = c['fulfillment'] == 'pickup';
    final cupon = cupones.where((x) => x['id'] == c['couponId']).firstOrNull;
    final descuento = cupon == null ? 0.0 : redondo(subtotal * numero(cupon['value']) / 100);
    final iva = redondo((subtotal - descuento) * .15);
    final envio = retiro ? 0.0 : 2.5;
    final propina = numero(c['tip']);
    final sePuede = abierto || c['scheduled_for'] != null;
    return json({
      'quote': {
        'items': platos,
        'subtotal': subtotal,
        'discount': descuento,
        'tax_rate': .15,
        'tax': iva,
        'delivery_fee': envio,
        'tip': propina,
        'total': redondo(subtotal - descuento + iva + envio + propina),
        'estimated_minutes': 45,
        'can_order': sePuede,
        'reason': sePuede ? null : 'El restaurante está cerrado ahora',
        'coupon': cupon == null ? null : {'id': cupon['id'], 'code': cupon['code'], 'free_shipping': false},
        'restaurant': {'min_order': '5.00', 'delivery_fee': '2.50', 'address': 'Av. de Ejemplo 100', 'city': 'Guayaquil'},
      },
    });
  }

  static const sesion = <String, dynamic>{
    'accessToken': 't',
    'refreshToken': 'r',
    'user': {
      'id': 'yo',
      'name': 'Carla Cliente',
      'email': 'carla@prueba.test',
      'phone': '0987654321',
      'role': 'customer',
      'created_at': '2026-01-05T12:00:00Z',
    },
  };

  /// Guarda una notificación y la anuncia, como el servidor.
  void notificar(Datos p, String titulo, String texto) {
    notificaciones.insert(0, {
      'id': 'n${notificaciones.length}',
      'type': 'status_changed',
      'title': titulo,
      'message': texto,
      'is_read': false,
      'created_at': DateTime.now().toUtc().toIso8601String(),
      'related_order_id': p['id'],
      'action_url': '/orders/${p['id']}',
    });
    vivo?.add(utf8.encode('id: ${DateTime.now().microsecondsSinceEpoch}\ndata: {"type":"notice","order_id":"${p['id']}"}\n\n'));
  }

  void avisar(Datos p) => vivo?.add(utf8.encode('id: ${DateTime.now().microsecondsSinceEpoch}\ndata: {"type":"order","order_id":"${p['id']}"}\n\n'));
}

bool _conLetra = false;

/// Con la letra de verdad, para que lo que no quepa aquí tampoco quepa en el celular.
Future<void> cargarLetra() async {
  if (_conLetra) return;
  _conLetra = true;
  for (final (familia, archivos) in [
    ('Asap', ['asap.ttf']),
    ('Sansita', ['sansita-700.ttf', 'sansita-800.ttf']),
  ]) {
    final cargador = FontLoader('packages/compartido/$familia');
    for (final a in archivos) {
      cargador.addFont(File('../compartido/fuentes/$a').readAsBytes().then((b) => ByteData.sublistView(b)));
    }
    await cargador.load();
  }
}

Finder ve(Pattern texto) => find.textContaining(texto, findRichText: true);

extension Abrir on WidgetTester {
  Future<Tienda> abrir(
    Servidor servidor, {
    bool conSesion = true,
    Size tamano = const Size(411, 890),
    double letra = 1,
    Almacen? almacen,
    TelefonoDePrueba? telefono,
  }) async {
    await runAsync(cargarLetra);
    view
      ..physicalSize = tamano
      ..devicePixelRatio = 1;
    platformDispatcher.textScaleFactorTestValue = letra;
    addTearDown(view.reset);
    addTearDown(platformDispatcher.clearAllTestValues);
    http.Client cliente() => MockClient.streaming(servidor.responder);
    final api = Api(base: 'http://x/api', almacen: almacen ?? AlmacenEnMemoria(), cliente: cliente());
    if (conSesion) await api.abrirSesion(Servidor.sesion);
    final tienda = Tienda(
      Servicios(
        api,
        app: 'cliente',
        enVivo: EnVivo(api, cliente: cliente),
        telefono: telefono,
      ),
    );
    await tienda.servicios.avisador.empezar();
    await tienda.empezar();
    await pumpWidget(AppCliente(tienda));
    await asentar();
    return tienda;
  }

  /// pumpAndSettle no sirve: hay cosas que giran mientras cargan.
  Future<void> asentar([int veces = 14]) async {
    for (var i = 0; i < veces; i++) {
      await pump(const Duration(milliseconds: 60));
    }
  }

  /// Toca lo último que lleve ese texto: lo de más arriba si hay una hoja abierta.
  Future<void> tocar(Pattern texto) => pulsar(ve(texto));

  /// Toca por el nombre que lee TalkBack.
  Future<void> tocarNombre(Pattern nombre) => pulsar(find.byWidgetPredicate((w) => w is Pulsable && w.etiqueta != null && w.etiqueta!.contains(nombre)));

  Future<void> pulsar(Finder todos) async {
    // Las listas largas solo construyen lo que se ve: se busca hacia arriba y hacia abajo
    for (final paso in [for (var i = 0; i < 12; i++) 300.0, for (var i = 0; i < 24; i++) -300.0]) {
      if (todos.evaluate().isNotEmpty) break;
      await drag(find.byWidgetPredicate((w) => w is Scrollable && w.axis == Axis.vertical).last, Offset(0, paso), warnIfMissed: false);
      await pump(const Duration(milliseconds: 300));
    }
    final f = todos.last;
    // Al centro: arriba puede taparlo un aviso
    await Scrollable.ensureVisible(element(f), alignment: .5);
    await pump(const Duration(milliseconds: 300));
    await tap(f);
    await asentar();
  }

  /// Escribe en el campo que tiene esa etiqueta.
  Future<void> escribir(String etiqueta, String texto) async {
    final f = find.descendant(of: find.byWidgetPredicate((w) => w is Campo && w.etiqueta == etiqueta).last, matching: find.byType(EditableText));
    await ensureVisible(f);
    await enterText(f, texto);
    await asentar(3);
  }

  /// Llega hasta la carta de un restaurante y agrega unas papas.
  Future<void> agregarPapas({int veces = 2}) async {
    await tocar('La Esquina Naranja');
    for (var i = 0; i < veces; i++) {
      await tocarNombre('Agregar Papas fritas');
    }
  }

  /// Cierra la app y deja correr los relojes que quedaban.
  Future<void> cerrar(Tienda t) async {
    await pumpWidget(const SizedBox());
    t.pedidos?.dispose();
    t.favoritos?.dispose();
    t.servicios.olvidar();
    t.servicios.enVivo.cerrar();
    quitarAvisos();
    await pump(const Duration(minutes: 3));
  }
}
