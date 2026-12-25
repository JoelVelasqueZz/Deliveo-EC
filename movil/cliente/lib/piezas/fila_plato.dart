import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/menu.dart';
import '../datos/tienda.dart';
import '../pantallas/plato.dart';
import 'carrito.dart';
import 'estrellas.dart';
import 'foto.dart';

/// Un plato de la carta: lo que se lee a la izquierda, la foto a la derecha y el más encima de ella.
class FilaPlato extends StatelessWidget {
  const FilaPlato(this.plato, {super.key, this.conLocal = false});

  final Plato plato;

  /// Con el nombre del restaurante, en favoritos.
  final bool conLocal;

  @override
  Widget build(BuildContext context) {
    final p = plato;
    final tienda = Tienda.de(context);
    return ListenableBuilder(
      listenable: Listenable.merge([tienda.carrito, tienda.favoritos]),
      builder: (context, _) {
        final enCarrito = tienda.carrito.cuantosDe(p.id);
        return Stack(
          children: [
            Pulsable(
              alTocar: () => abrirPlato(context, p),
              construir: (context, pulsado) => Container(
                color: pulsado ? Colores.panel : Colores.blanco,
                padding: const EdgeInsets.fromLTRB(margen, 14, margen, 14),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(p.nombre, style: Letra.asap(17, peso: 600, alto: 1.25, color: p.agotado ? Colores.gris : Colores.tinta)),
                          if (conLocal) Text(p.restauranteNombre, style: Letra.asap(15, peso: 500, color: Colores.mora)),
                          if (p.descripcion.isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(top: 3),
                              child: Text(
                                p.descripcion,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: Letra.asap(15, alto: 1.35, color: Colores.gris),
                              ),
                            ),
                          const SizedBox(height: 7),
                          Wrap(
                            spacing: 10,
                            runSpacing: 4,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              Text(dinero(p.precio), style: Letra.asap(17, peso: 700, cifras: true)),
                              Calificacion(p.nota, p.resenas, vacio: null),
                              if (!conLocal && tienda.esFavorito(p.id))
                                Semantics(
                                  label: 'En tus favoritos',
                                  child: const Icono(Trazo.corazonLleno, color: Colores.mora, tamano: 17),
                                ),
                              if (p.agotado) Insignia(conLocal ? 'No disponible' : 'Agotado hoy'),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 14),
                    ClipRRect(
                      borderRadius: Radios.boton,
                      child: SizedBox.square(
                        dimension: 104,
                        child: Foto(p.imagen, nombre: p.nombre, tipo: p.categoria, apagada: p.agotado),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (!p.agotado)
              Positioned(
                right: margen - 6,
                top: 14 + 104 - 46,
                child: _Mas(
                  cuantos: enCarrito,
                  nombre: 'Agregar ${p.nombre}',
                  // Con extras hay que elegir: se abre el plato
                  alTocar: () => p.conExtras ? abrirPlato(context, p) : agregarAlCarrito(context, p),
                ),
              ),
          ],
        );
      },
    );
  }
}

/// El más sobre la foto. Cuando ya hay en el carrito, dice cuántos.
class _Mas extends StatelessWidget {
  const _Mas({required this.cuantos, required this.nombre, required this.alTocar});

  final int cuantos;
  final String nombre;
  final VoidCallback alTocar;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    etiqueta: cuantos > 0 ? '$nombre, $cuantos en el carrito' : nombre,
    construir: (context, pulsado) => SizedBox.square(
      dimension: 52,
      child: Center(
        child: AnimatedContainer(
          duration: Movimiento.de(context, 180),
          curve: Movimiento.curva,
          width: 40,
          height: 40,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: cuantos > 0 ? Colores.mora : (pulsado ? Colores.moraSuave : Colores.blanco),
            borderRadius: Radios.boton,
            boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 6, offset: Offset(0, 2))],
          ),
          child: cuantos > 0
              ? Text(
                  '$cuantos',
                  textScaler: TextScaler.noScaling,
                  style: Letra.asap(17, peso: 700, alto: 1, color: Colores.blanco, cifras: true),
                )
              : const Icono(Trazo.mas, color: Colores.mora, tamano: 24, grosor: 2.2),
        ),
      ),
    ),
  );
}
