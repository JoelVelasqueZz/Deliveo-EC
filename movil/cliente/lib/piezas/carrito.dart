import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/menu.dart';
import '../datos/tienda.dart';
import '../pantallas/carrito.dart';

/// Agrega un plato. Si el carrito es de otro restaurante, pregunta antes de vaciarlo. Devuelve si se agregó.
Future<bool> agregarAlCarrito(BuildContext context, Plato plato, {int cantidad = 1, List<Extra> extras = const []}) async {
  final carrito = Tienda.de(context).carrito;
  if (carrito.esDeOtro(plato)) {
    final vaciar = await preguntar(
      context,
      '¿Vaciar tu carrito?',
      texto: 'Tienes platos de ${carrito.restaurante!.nombre}. Cada pedido es de un solo restaurante: para agregar ${plato.nombre} hay que vaciar el carrito.',
      confirmar: 'Vaciar y agregar',
      cancelar: 'Dejarlo igual',
    );
    if (!vaciar) return false;
    carrito.vaciar();
  }
  carrito.agregar(plato, cantidad: cantidad, extras: extras);
  HapticFeedback.lightImpact();
  return true;
}

/// "Ver carrito", siempre a la altura del pulgar mientras haya algo en él.
class BarraCarrito extends StatelessWidget {
  const BarraCarrito({super.key, this.sobreBarra = false});

  /// Si debajo hay pestañas.
  final bool sobreBarra;

  @override
  Widget build(BuildContext context) {
    final carrito = Tienda.de(context).carrito;
    return ListenableBuilder(
      listenable: carrito,
      builder: (context, _) => AnimatedSize(
        duration: Movimiento.de(context, 220),
        curve: Movimiento.curva,
        alignment: Alignment.topCenter,
        child: carrito.vacio
            ? const SizedBox(width: double.infinity)
            : PieFijo(
                sobreBarra: sobreBarra,
                child: Pulsable(
                  alTocar: () => irA(context, const PantallaCarrito()),
                  etiqueta: 'Ver carrito, ${cuantos(carrito.unidades, 'plato', 'platos')} de ${carrito.restaurante!.nombre}, ${dinero(carrito.subtotal)}',
                  construir: (context, pulsado) => Container(
                    constraints: const BoxConstraints(minHeight: 60),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    decoration: BoxDecoration(color: pulsado ? Colores.moraFuerte : Colores.mora, borderRadius: Radios.boton),
                    child: Row(
                      children: [
                        _Cuenta(carrito.unidades),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('Ver carrito', style: Letra.asap(18, peso: 600, alto: 1.2, color: Colores.blanco)),
                              Text(
                                carrito.restaurante!.nombre,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: Letra.asap(14, alto: 1.2, color: const Color(0xFFEFD9E2)),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        Text(dinero(carrito.subtotal), style: Letra.asap(18, peso: 700, color: Colores.blanco, cifras: true)),
                      ],
                    ),
                  ),
                ),
              ),
      ),
    );
  }
}

/// Cuántos platos hay. Da un salto corto cuando entra uno.
class _Cuenta extends StatefulWidget {
  const _Cuenta(this.n);

  final int n;

  @override
  State<_Cuenta> createState() => _CuentaState();
}

class _CuentaState extends State<_Cuenta> with SingleTickerProviderStateMixin {
  late final _salto = AnimationController(vsync: this, duration: const Duration(milliseconds: 260), value: 1);

  @override
  void didUpdateWidget(_Cuenta antes) {
    super.didUpdateWidget(antes);
    if (widget.n > antes.n && !Movimiento.quieto(context)) _salto.forward(from: 0);
  }

  @override
  void dispose() {
    _salto.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ScaleTransition(
    scale: Tween(begin: 1.35, end: 1.0).animate(CurvedAnimation(parent: _salto, curve: Movimiento.curva)),
    child: Container(
      constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
      alignment: Alignment.center,
      padding: const EdgeInsets.symmetric(horizontal: 6),
      decoration: const BoxDecoration(color: Colores.maracuya, borderRadius: Radios.campo),
      child: Text('${widget.n}', textScaler: TextScaler.noScaling, style: Letra.asap(17, peso: 700, alto: 1, cifras: true)),
    ),
  );
}
