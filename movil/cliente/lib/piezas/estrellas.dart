import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/menu.dart';

/// "4.6 (12)" con su estrella. Sin reseñas dice "Nuevo", o nada.
class Calificacion extends StatelessWidget {
  const Calificacion(this.promedio, this.total, {super.key, this.vacio = 'Nuevo'});

  final double promedio;
  final int total;
  final String? vacio;

  @override
  Widget build(BuildContext context) {
    if (total == 0) return vacio == null ? const SizedBox.shrink() : Text(vacio!, style: Letra.asap(15, peso: 600, color: Colores.gris));
    return Semantics(
      label: '${promedio.toStringAsFixed(1)} de 5, ${cuantos(total, 'reseña', 'reseñas')}',
      excludeSemantics: true,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icono(Trazo.estrella, color: Colores.estrella, tamano: 17),
          const SizedBox(width: 4),
          Text(promedio.toStringAsFixed(1), style: Letra.asap(15, peso: 600, cifras: true)),
          Text(' ($total)', style: Letra.asap(15, color: Colores.gris, cifras: true)),
        ],
      ),
    );
  }
}

/// De 1 a 5, solo para ver.
class Estrellas extends StatelessWidget {
  const Estrellas(this.valor, {super.key, this.tamano = 18});

  final int valor;
  final double tamano;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '$valor de 5 estrellas',
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [for (var n = 1; n <= 5; n++) Icono(Trazo.estrella, color: n <= valor ? Colores.estrella : Colores.linea, tamano: tamano)],
    ),
  );
}

/// De 1 a 5, para elegir. "nombre" es lo que se califica.
class ElegirEstrellas extends StatelessWidget {
  const ElegirEstrellas({super.key, required this.nombre, required this.valor, required this.alCambiar, this.tamano = 34});

  final String nombre;
  final int valor;
  final ValueChanged<int> alCambiar;
  final double tamano;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      for (var n = 1; n <= 5; n++)
        Pulsable(
          alTocar: () => alCambiar(n),
          etiqueta: '$nombre: $n de 5',
          elegido: valor == n,
          construir: (context, pulsado) => SizedBox(
            width: tamano + 14,
            height: 52,
            child: Center(
              child: AnimatedScale(
                scale: pulsado ? 0.85 : 1,
                duration: Movimiento.de(context, 120),
                child: Icono(Trazo.estrella, color: n <= valor ? Colores.estrella : Colores.borde, tamano: tamano),
              ),
            ),
          ),
        ),
    ],
  );
}

/// Una reseña ya escrita.
class FichaResena extends StatelessWidget {
  const FichaResena(this.resena, {super.key, this.restaurante = 'el restaurante'});

  final Resena resena;
  final String restaurante;

  @override
  Widget build(BuildContext context) {
    final r = resena;
    Widget parte(String nombre, int nota) => Row(
      children: [
        Expanded(child: Text(nombre, style: Letra.gris)),
        const SizedBox(width: 10),
        Estrellas(nota, tamano: 15),
      ],
    );
    return Pila(
      hueco: 8,
      children: [
        Wrap(
          spacing: 10,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Estrellas(r.local),
            if (r.cliente.isNotEmpty) Text(r.cliente, style: Letra.fuerte),
            Text(fechaCorta(r.fecha), style: Letra.gris),
          ],
        ),
        if (r.comentario.isNotEmpty) Text(r.comentario, style: Letra.normal),
        for (final (nombre, nota) in r.platos) parte(nombre, nota),
        if (r.reparto > 0) parte('Repartidor', r.reparto),
        if (r.respuesta.isNotEmpty)
          Container(
            padding: const EdgeInsets.only(left: 12),
            decoration: const BoxDecoration(
              border: Border(left: BorderSide(width: 3, color: Colores.mora)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Respuesta de $restaurante', style: Letra.asap(15, peso: 600)),
                Text(r.respuesta, style: Letra.normal),
              ],
            ),
          ),
      ],
    );
  }
}
