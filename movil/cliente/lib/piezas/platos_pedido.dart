import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/carrito.dart';
import '../datos/pedido.dart';

/// Los platos como en una comanda: cuántos, qué y cuánto cuesta.
class _Lineas extends StatelessWidget {
  const _Lineas(this.lineas);

  final List<({int cantidad, String nombre, String? extras, double unidad, double total})> lineas;

  @override
  Widget build(BuildContext context) => Pila(
    hueco: 10,
    children: [
      for (final l in lineas)
        MergeSemantics(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ConstrainedBox(
                constraints: const BoxConstraints(minWidth: 26),
                child: Text('${l.cantidad}', style: Letra.cifra(19, color: Colores.mora)),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l.nombre, style: Letra.asap(16, peso: 600, alto: 1.3)),
                    if (l.extras != null) Text('con ${l.extras}', style: Letra.asap(15, alto: 1.35, color: Colores.gris)),
                    if (l.cantidad > 1) Text('${dinero(l.unidad)} cada uno', style: Letra.asap(14, alto: 1.35, color: Colores.gris)),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Text(dinero(l.total), style: Letra.asap(16, cifras: true, alto: 1.3)),
            ],
          ),
        ),
    ],
  );
}

class PlatosDeCarrito extends StatelessWidget {
  const PlatosDeCarrito(this.lineas, {super.key});

  final List<Linea> lineas;

  @override
  Widget build(BuildContext context) => _Lineas([
    for (final l in lineas)
      (cantidad: l.cantidad, nombre: l.nombre, extras: l.extras.isEmpty ? null : l.extras.map((e) => e.nombre).join(', '), unidad: l.unidad, total: l.total),
  ]);
}

class PlatosDePedido extends StatelessWidget {
  const PlatosDePedido(this.platos, {super.key});

  final List<PlatoPedido> platos;

  @override
  Widget build(BuildContext context) => _Lineas([
    for (final p in platos)
      (
        cantidad: p.cantidad,
        nombre: p.nombre,
        extras: p.extras.isEmpty ? null : p.extras.map((e) => '${e.nombre} (+${dinero(e.precio)})').join(', '),
        unidad: p.unidad,
        total: p.subtotal,
      ),
  ]);
}
