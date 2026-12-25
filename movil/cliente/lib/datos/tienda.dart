import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/widgets.dart';

import 'carrito.dart';
import 'menu.dart';
import 'pedido.dart';

/// Lo que acompaña a toda la app del cliente: el carrito, sus pedidos y sus favoritos.
class Tienda extends ChangeNotifier {
  Tienda(this.servicios) : carrito = Carrito(servicios.api.almacen) {
    servicios.api.addListener(_alCambiarSesion);
  }

  final Servicios servicios;
  final Carrito carrito;
  Api get api => servicios.api;

  /// Qué pestaña se mira. La cambian también otras pantallas: "Ver restaurantes", un pedido recién hecho.
  final pestana = ValueNotifier(0);

  /// Un código que se eligió en Promociones, para que ya esté puesto al pagar.
  String? cupon;

  /// Lo que se estaba haciendo cuando hizo falta entrar.
  void Function(BuildContext context)? alEntrar;

  String? _usuario;
  Cargador<List<Pedido>>? pedidos;
  Cargador<List<Plato>>? favoritos;

  bool get haySesion => api.haySesion;
  bool get puedePedir => !haySesion || const ['customer', 'admin'].contains(api.usuario!.rol);

  Future<void> empezar() async {
    await carrito.recuperar();
    _alCambiarSesion();
  }

  void _alCambiarSesion() {
    final id = api.usuario?.id;
    if (id == _usuario) return;
    carrito.deQuien(id, cerroSesion: id == null);
    if (id == null) {
      cupon = null;
      alEntrar = null;
      pestana.value = 0;
    }
    _usuario = id;
    pedidos?.dispose();
    favoritos?.dispose();
    pedidos = favoritos = null;
    if (id != null && puedePedir) {
      pedidos = Cargador(
        pedir: () => api.get('/orders'),
        leer: Pedido.de,
        enVivo: servicios.enVivo,
        interesa: (e) => e.tipo != 'available',
        api: api,
        copia: 'pedidos', // sin conexión, el PIN de lo que viene en camino sigue a la vista
      );
      favoritos = Cargador(pedir: () => api.get('/favorites'), leer: (d) => lista(d['favorites'], Plato.new), respaldo: const Duration(minutes: 30));
      pedidos!.addListener(_seguirPedidos);
      unawaited(pedidos!.empezar());
      unawaited(favoritos!.empezar());
      unawaited(servicios.bandeja.empezar());
    }
    notifyListeners();
  }

  /// Mientras un pedido se mueve, la app sigue conectada al minimizarla. Uno programado todavía no se mueve.
  void _seguirPedidos() {
    final activos = enCurso.where((p) => const {'placed', 'confirmed', 'preparing', 'ready', 'delivering'}.contains(p.estado)).toList();
    switch (activos) {
      case []:
        servicios.avisador.dejar();
      case [final p]:
        servicios.avisador.seguir(p.restauranteNombre.isEmpty ? 'Tu pedido' : p.restauranteNombre, [p.titular, if (p.estado != 'ready') ?p.cuando].join('. '));
      default:
        servicios.avisador.seguir('Tienes ${activos.length} pedidos en curso', 'Te avisamos cuando cambie alguno');
    }
  }

  List<Pedido> get enCurso => pedidos?.datos?.where((p) => !p.terminado).toList() ?? const [];
  bool esFavorito(String plato) => favoritos?.datos?.any((p) => p.id == plato) ?? false;

  /// Se ve al instante; si el servidor no lo guarda, vuelve a como estaba.
  Future<void> alternarFavorito(Plato plato) async {
    final f = favoritos;
    if (f == null) return;
    final antes = f.datos ?? const [];
    final estaba = esFavorito(plato.id);
    f.poner(
      estaba
          ? [
              for (final p in antes)
                if (p.id != plato.id) p,
            ]
          : [plato, ...antes],
    );
    try {
      await (estaba ? api.delete('/favorites/${plato.id}') : api.post('/favorites/${plato.id}'));
    } on ErrorApi catch (error) {
      avisar(error is SinConexion ? mensajeDe(error, '') : 'No se pudo cambiar el favorito. Inténtalo de nuevo.');
    }
    if (favoritos == f) await f.cargar();
  }

  static Tienda de(BuildContext context) => context.getInheritedWidgetOfExactType<AlcanceTienda>()!.tienda;
}

class AlcanceTienda extends InheritedWidget {
  const AlcanceTienda({super.key, required this.tienda, required super.child});

  final Tienda tienda;

  @override
  bool updateShouldNotify(AlcanceTienda antes) => antes.tienda != tienda;
}
