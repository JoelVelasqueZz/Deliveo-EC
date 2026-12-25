import 'package:compartido/compartido.dart';

/// Una lista del servidor, que puede faltar.
List<T> lista<T>(Object? valor, T Function(Datos) leer) => [for (final x in (valor as List? ?? const [])) leer((x as Map).cast())];

String _texto(Object? valor) => '${valor ?? ''}';

class Extra {
  const Extra(this.id, this.nombre, this.precio);
  Extra.de(Datos d) : this(_texto(d['id']), _texto(d['name']), numero(d['price']));

  final String id;
  final String nombre;
  final double precio;

  Datos get datos => {'id': id, 'name': nombre, 'price': precio};
}

class Plato {
  Plato(Datos d, {String? local, String? nombreLocal, this.categoria = ''})
    : id = _texto(d['id']),
      nombre = _texto(d['name']),
      descripcion = _texto(d['description']),
      precio = numero(d['price']),
      imagen = d['image_url'] as String?,
      minutos = numero(d['preparation_time']).toInt(),
      calorias = numero(d['calories']).toInt(),
      agotado = d['sold_out'] == true || d['is_available'] == false,
      conExtras = d['has_extras'] != false, // Favoritos no lo dice: se abre el plato, que es donde se eligen
      nota = numero(d['rating']),
      resenas = numero(d['rating_count']).toInt(),
      restaurante = _texto(local ?? d['restaurant_id']),
      restauranteNombre = _texto(nombreLocal ?? d['restaurant_name']),
      extras = lista(d['extras'], Extra.de);

  final String id;
  final String nombre;
  final String descripcion;
  final double precio;
  final String? imagen;
  final int minutos;
  final int calorias;
  final bool agotado;

  /// Si se puede pedir con algo más. Cuáles, solo lo dice la ficha del plato.
  final bool conExtras;
  final double nota;
  final int resenas;
  final String restaurante;
  final String restauranteNombre;
  final String categoria;
  final List<Extra> extras;
}

class Seccion {
  Seccion(this.nombre, this.platos);

  final String nombre;
  final List<Plato> platos;
}

class Restaurante {
  Restaurante(Datos d)
    : id = _texto(d['id']),
      nombre = _texto(d['name']),
      descripcion = _texto(d['description']),
      tipo = _texto(d['cuisine']),
      imagen = d['image_url'] as String?,
      direccion = [d['address'], d['city']].where((x) => x != null && x != '').join(', '),
      envio = numero(d['delivery_fee']),
      minimo = numero(d['min_order']),
      minutos = numero(d['prep_minutes']).toInt(),
      ocupado = d['is_busy'] == true,
      nota = numero(d['rating']),
      resenas = numero(d['rating_count']).toInt(),
      abierto = d['is_open'] == true,
      recibe = d['accepts_orders'] == true,
      motivo = _texto(d['reason']),
      _siempre = d['always_open'] == true,
      _cierra = d['closes_at'],
      _abre = d['opens_at'],
      _vuelve = d['paused_until'],
      coincidencias = [for (final m in (d['matches'] as List? ?? const [])) '$m'],
      horario = [for (final h in (d['hours'] as List? ?? const [])) ((h as Map)['day_of_week'] as int, _texto(h['opens']), _texto(h['closes']))];

  final String id;
  final String nombre;
  final String descripcion;
  final String tipo;
  final String? imagen;
  final String direccion;
  final double envio;
  final double minimo;
  final int minutos;
  final bool ocupado;
  final double nota;
  final int resenas;
  final bool abierto;

  /// Si recibe pedidos en este momento.
  final bool recibe;
  final String motivo;
  final bool _siempre;
  final Object? _cierra;
  final Object? _abre;
  final Object? _vuelve;

  /// Los platos que responden a lo que se buscó.
  final List<String> coincidencias;

  /// Día (0 es domingo), hora de abrir y de cerrar.
  final List<(int, String, String)> horario;

  String get estado => !abierto ? 'Cerrado' : (recibe ? 'Abierto' : 'En pausa');
  Tono get tono => !abierto ? Tono.neutro : (recibe ? Tono.bien : Tono.pide);

  /// "Cierra a las 22:00", "Abre mañana a las 09:00".
  String get detalle {
    if (!abierto) return _abre == null ? 'Sin horario por ahora' : 'Abre ${diaYHora(_abre)}';
    if (!recibe) return _vuelve == null ? '' : 'Vuelve ${diaYHora(_vuelve)}';
    return _siempre ? 'Abierto las 24 horas' : 'Cierra a las ${hora(_cierra)}';
  }

  static const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  String turnosDe(int dia) {
    final turnos = [
      for (final (d, abre, cierra) in horario)
        if (d == dia) abre == cierra ? '24 horas' : '$abre a $cierra',
    ];
    return turnos.isEmpty ? 'Cerrado' : turnos.join(' y ');
  }
}

class Listado {
  Listado(Datos d) : restaurantes = lista(d['restaurants'], Restaurante.new), tipos = [for (final t in (d['cuisines'] as List? ?? const [])) '$t'];

  final List<Restaurante> restaurantes;
  final List<String> tipos;
}

/// Un restaurante con su menú.
class Carta {
  Carta(Datos d) : restaurante = Restaurante((d['restaurant'] as Map).cast()), secciones = _secciones(d);

  final Restaurante restaurante;
  final List<Seccion> secciones;

  static List<Seccion> _secciones(Datos d) {
    final r = (d['restaurant'] as Map).cast<String, dynamic>();
    return lista(
      d['categories'],
      (c) => Seccion(_texto(c['name']), lista(c['products'], (p) => Plato(p, local: '${r['id']}', nombreLocal: '${r['name']}', categoria: _texto(c['name'])))),
    ).where((s) => s.platos.isNotEmpty).toList();
  }
}

class Resena {
  Resena(Datos d)
    : local = numero(d['restaurant_rating']).toInt(),
      reparto = numero(d['courier_rating']).toInt(),
      comentario = _texto(d['comment']),
      cliente = _texto(d['customer_name']),
      respuesta = _texto(d['reply']),
      fecha = d['created_at'],
      platos = lista(d['products'], (p) => (_texto(p['name']), numero(p['rating']).toInt()));

  final int local;
  final int reparto;
  final String comentario;
  final String cliente;
  final String respuesta;
  final Object? fecha;
  final List<(String, int)> platos;
}

class Cupon {
  Cupon(Datos d)
    : id = _texto(d['id']),
      codigo = _texto(d['code']),
      nombre = _texto(d['name']),
      descripcion = _texto(d['description']),
      tipo = _texto(d['type']),
      _valor = numero(d['value']),
      minimo = numero(d['min_amount']),
      tope = numero(d['max_discount']),
      dia = d['day_of_week'] as int?,
      finDeSemana = d['is_weekend_only'] == true,
      primeraCompra = d['trigger_type'] == 'first_purchase',
      vence = d['valid_until'],
      restaurante = d['restaurant_id'] as String?,
      restauranteNombre = d['restaurant_name'] as String?,
      personal = d['is_personal'] == true,
      usado = numero(d['times_used']).toInt(),
      quedan = d['uses_remaining'] == null ? null : numero(d['uses_remaining']).toInt(),
      veces = numero(d['max_uses_per_user']).toInt(),
      agotado = d['is_exhausted'] == true,
      hoy = d['is_available_today'] == true;

  final String id;
  final String codigo;
  final String nombre;
  final String descripcion;
  final String tipo;
  final double _valor;
  final double minimo;
  final double tope;
  final int? dia;
  final bool finDeSemana;
  final bool primeraCompra;
  final Object? vence;
  final String? restaurante;
  final String? restauranteNombre;
  final bool personal;
  final int usado;
  final int? quedan;
  final int veces;
  final bool agotado;
  final bool hoy;

  static String _corto(double n) => n == n.roundToDouble() ? '${n.toInt()}' : n.toStringAsFixed(2);

  /// Lo grande del talón: "20 %" y "de descuento".
  (String, String) get valor => switch (tipo) {
    'percentage' => ('${_corto(_valor)} %', 'de descuento'),
    'fixed' => ('\$${_corto(_valor)}', 'de descuento'),
    'free_shipping' => ('Envío', 'gratis'),
    _ => ('', ''),
  };

  String get donde => restauranteNombre != null ? 'Solo en $restauranteNombre' : (personal ? 'Solo para ti' : 'En todos los restaurantes');
  String? get compraMinima => minimo > 0 ? 'Compra mínima de ${dinero(minimo)}' : null;

  static const _dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

  /// Qué días se puede usar. Nulo si es cualquiera.
  String? get cuando {
    if (dia != null) return 'Válido solo los ${const ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'][dia!]}';
    if (finDeSemana) return 'Válido solo fines de semana';
    return primeraCompra ? 'Solo primera compra' : null;
  }

  /// "Vuelve el lunes, en 3 días". Nulo si hoy se puede.
  String? get vuelve {
    if (hoy) return null;
    final hoyEs = ahora().toUtc().subtract(const Duration(hours: 5)).weekday % 7;
    String faltan(int d) {
      final n = (d - hoyEs + 7) % 7 == 0 ? 7 : (d - hoyEs + 7) % 7;
      return 'en ${cuantos(n, 'día', 'días')}';
    }

    if (dia != null) return 'Vuelve el ${_dias[dia!]}, ${faltan(dia!)}';
    return finDeSemana ? 'Vuelve el fin de semana, ${faltan(6)}' : null;
  }

  static List<Cupon> de(Datos d) => lista(d['coupons'], Cupon.new);
}
