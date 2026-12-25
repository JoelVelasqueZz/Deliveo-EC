import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/entrega.dart';

/// La entrega terminó: lo ganado, lo cobrado y qué sigue.
class PantallaEntregado extends StatefulWidget {
  const PantallaEntregado(this.entrega, {super.key, required this.quedan});

  final Entrega entrega;
  final int quedan;

  @override
  State<PantallaEntregado> createState() => _PantallaEntregadoState();
}

class _PantallaEntregadoState extends State<PantallaEntregado> with SingleTickerProviderStateMixin {
  late final _paso = AnimationController(vsync: this, duration: const Duration(milliseconds: 280));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_paso.isDismissed) Movimiento.quieto(context) ? _paso.value = 1 : _paso.forward();
  }

  @override
  void dispose() {
    _paso.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final e = widget.entrega;
    return Scaffold(
      backgroundColor: Colores.hojaSuave,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Expanded(
              child: Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(margen),
                  child: AnimatedBuilder(
                    animation: _paso,
                    // La comanda termina de salir por el riel y el sello cae encima
                    builder: (context, hijo) => Transform.translate(offset: Offset(0, 40 * (1 - Movimiento.curva.transform(_paso.value))), child: hijo),
                    child: Comanda(
                      filo: FiloComanda.lista,
                      relleno: 24,
                      child: Column(
                        children: [
                          ScaleTransition(
                            scale: Tween(begin: 1.6, end: 1.0).animate(CurvedAnimation(parent: _paso, curve: Movimiento.curva)),
                            child: Container(
                              width: 84,
                              height: 84,
                              alignment: Alignment.center,
                              decoration: const BoxDecoration(color: Colores.hoja, shape: BoxShape.circle),
                              child: const Icono(Trazo.listo, color: Colores.blanco, tamano: 46, grosor: 2.5),
                            ),
                          ),
                          const SizedBox(height: 16),
                          Semantics(header: true, liveRegion: true, child: Text('Entregado', style: Letra.asap(30, peso: 700, alto: 1.1))),
                          const SizedBox(height: 4),
                          NumeroPedido(e.numeroCorto, tamano: 20),
                          if (e.gana != null) ...[
                            const SizedBox(height: 22),
                            Text('Ganaste', style: Letra.asap(16, color: Colores.gris)),
                            Text(dinero(e.gana), style: Letra.cifra(56, color: Colores.hojaFuerte)),
                          ],
                          if (e.cobrar != null) ...[
                            const SizedBox(height: 20),
                            Nota('Cobraste ${dinero(e.cobrar)} en efectivo. Queda anotado en Ganancias.', icono: Trazo.efectivo),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            PieFijo(
              child: Boton(
                switch (widget.quedan) {
                  0 => 'Buscar otro pedido',
                  1 => 'Seguir con la otra entrega',
                  final n => 'Seguir con las otras $n',
                },
                grande: true,
                alTocar: () => Navigator.pop(context),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
