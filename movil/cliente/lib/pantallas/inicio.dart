import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/menu.dart';
import '../datos/tienda.dart';
import '../piezas/carrito.dart';
import '../piezas/entrada.dart';
import 'favoritos.dart';
import 'pedidos.dart';
import 'promociones.dart';
import 'restaurantes.dart';

/// Las cuatro pestañas, con el carrito encima de ellas mientras tenga algo.
class Inicio extends StatefulWidget {
  const Inicio({super.key});

  @override
  State<Inicio> createState() => _InicioState();
}

class _InicioState extends State<Inicio> {
  late final _tienda = Tienda.de(context);
  Timer? _espera;
  String? _usuario;

  @override
  void initState() {
    super.initState();
    _tienda.addListener(_alCambiar);
    _alCambiar();
  }

  @override
  void dispose() {
    _tienda.removeListener(_alCambiar);
    _espera?.cancel();
    super.dispose();
  }

  void _alCambiar() {
    final usuario = _tienda.api.usuario?.id;
    if (usuario == _usuario) return;
    _usuario = usuario;
    _espera?.cancel();
    if (usuario == null) return;
    final seguir = _tienda.alEntrar;
    _tienda.alEntrar = null;
    // Primero se cierran las pantallas de entrar; después se sigue con lo que se estaba haciendo
    if (seguir != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? seguir(context) : null));
      return;
    }
    if (_tienda.api.usuario?.rol == 'customer') _espera = Timer(const Duration(seconds: 1), () => _bienvenida(usuario));
  }

  Future<void> _bienvenida(String usuario) async {
    final visto = 'visto_bienvenida_$usuario';
    try {
      if (await _tienda.api.almacen.leer(visto) != null) return;
      final cupon = Cupon.de(await _tienda.api.get('/coupons/available')).where((c) => c.primeraCompra && !c.agotado).firstOrNull;
      // Solo si sigue en la primera pantalla: encima de otra cosa estorbaría
      if (cupon == null || !mounted || !(ModalRoute.of(context)?.isCurrent ?? false)) return;
      await _tienda.api.almacen.guardar(visto, 'si');
      if (!mounted) return;
      final usar = await abrirHoja<bool>(context, (_) => HojaBienvenida(cupon));
      if (usar != true) return;
      _tienda.cupon = cupon.codigo;
      _tienda.pestana.value = 0;
      avisar('Al pagar ya estará puesto ${cupon.codigo}', TipoAviso.bien);
    } on ErrorApi catch (e) {
      debugPrint('Sin cupón de bienvenida: ${e.estado}');
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([_tienda.pestana, _tienda, _tienda.pedidos]),
    builder: (context, _) {
      final pestana = _tienda.pestana.value;
      return PopScope(
        // Atrás vuelve primero a Restaurantes
        canPop: pestana == 0,
        onPopInvokedWithResult: (salio, _) {
          if (!salio) _tienda.pestana.value = 0;
        },
        child: Scaffold(
          body: Column(
            children: [
              Expanded(
                child: IndexedStack(index: pestana, children: const [Restaurantes(), Pedidos(), Favoritos(), _Cuenta()]),
              ),
              if (pestana != 3) const BarraCarrito(sobreBarra: true),
            ],
          ),
          bottomNavigationBar: BarraAbajo(
            actual: pestana,
            alElegir: (i) => _tienda.pestana.value = i,
            pestanas: [
              const Pestana(Trazo.tienda, 'Restaurantes'),
              Pestana(Trazo.comanda, 'Pedidos', cuenta: _tienda.enCurso.length),
              const Pestana(Trazo.corazon, 'Favoritos'),
              const Pestana(Trazo.persona, 'Cuenta'),
            ],
          ),
        ),
      );
    },
  );
}

class _Cuenta extends StatelessWidget {
  const _Cuenta();

  @override
  Widget build(BuildContext context) {
    final tienda = Tienda.de(context);
    return ListenableBuilder(
      listenable: tienda,
      builder: (context, _) => tienda.haySesion
          ? PantallaCuenta(
              rol: tienda.api.usuario?.rol == 'admin' ? 'Administrador' : 'Cliente',
              volver: false,
              antes: [
                Renglon(icono: Trazo.cupon, nombre: 'Promociones', alTocar: () => irA(context, const PantallaPromociones())),
                Renglon(
                  icono: Trazo.campana,
                  nombre: 'Notificaciones',
                  alTocar: () => irA(context, const PantallaAvisos(vacio: CampanaCliente.vacio, alAbrir: CampanaCliente.abrir)),
                ),
              ],
            )
          : const Column(
              children: [
                BarraArriba(titulo: 'Tu cuenta'),
                Expanded(
                  child: HaceFaltaEntrar(
                    icono: Trazo.persona,
                    titulo: 'Entra para pedir',
                    texto: 'Mirar no necesita cuenta. Para pedir, guardamos tu dirección y te avisamos cómo va todo.',
                  ),
                ),
              ],
            ),
    );
  }
}
