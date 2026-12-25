import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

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
    _tienda.servicios.avisador.tocada.addListener(_alTocarAviso);
    _alCambiar();
    _alTocarAviso(); // pudo abrirse la app con ese toque
  }

  @override
  void dispose() {
    _tienda.removeListener(_alCambiar);
    _tienda.servicios.avisador.tocada.removeListener(_alTocarAviso);
    _espera?.cancel();
    super.dispose();
  }

  void _alTocarAviso() {
    final n = _tienda.servicios.avisador.tocada.value;
    if (n == null || !_tienda.haySesion) return;
    _tienda.servicios.avisador.tocada.value = null;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(_tienda.servicios.leida(n));
      if (_tienda.servicios.avisador.aLaVista == n.pedido) return;
      CampanaCliente.abrir(context, n);
    });
    WidgetsBinding.instance.ensureVisualUpdate();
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
    }
    // Si lo que seguía era pagar, lo ofrece esa pantalla
    _espera = Timer(const Duration(seconds: 1), _bienvenida);
  }

  Future<void> _bienvenida() async {
    final codigo = await ofrecerBienvenida(context, _tienda);
    if (codigo == null) return;
    _tienda.cupon = codigo;
    _tienda.pestana.value = 0;
    avisar('Al pagar ya estará puesto $codigo', TipoAviso.bien);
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
