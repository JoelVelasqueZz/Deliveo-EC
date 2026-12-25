import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/tienda.dart';
import '../piezas/entrada.dart';
import '../piezas/fila_plato.dart';

class Favoritos extends StatelessWidget {
  const Favoritos({super.key});

  @override
  Widget build(BuildContext context) {
    final tienda = Tienda.de(context);
    return Column(
      children: [
        const BarraArriba(titulo: 'Favoritos'),
        Expanded(
          child: ListenableBuilder(
            listenable: tienda,
            builder: (context, _) {
              final f = tienda.favoritos;
              if (f == null) {
                return const HaceFaltaEntrar(
                  icono: Trazo.corazon,
                  titulo: 'Tus platos favoritos',
                  texto: 'Entra para guardar los que más te gustan y pedirlos sin buscarlos.',
                );
              }
              return ListenableBuilder(
                listenable: f,
                builder: (context, _) {
                  final platos = f.datos;
                  if (platos == null) {
                    return f.error == null ? const Cargando('Cargando tus favoritos...') : Center(child: NoCargo(f, titulo: 'No se pudieron cargar'));
                  }
                  if (platos.isEmpty) {
                    return Center(
                      child: SingleChildScrollView(
                        child: Vacio(
                          icono: Trazo.corazon,
                          titulo: 'Todavía no tienes favoritos',
                          texto: 'Abre un plato y toca el corazón para encontrarlo aquí la próxima vez.',
                          salida: Boton('Ver restaurantes', ancho: false, alTocar: () => tienda.pestana.value = 0),
                        ),
                      ),
                    );
                  }
                  return RefreshIndicator(
                    color: Colores.mora,
                    backgroundColor: Colores.blanco,
                    onRefresh: f.cargar,
                    child: ListView.separated(
                      padding: EdgeInsets.zero,
                      physics: const AlwaysScrollableScrollPhysics(),
                      itemCount: platos.length + 1,
                      separatorBuilder: (_, i) => i == 0 ? const SizedBox.shrink() : const Divider(height: 1, color: Colores.linea),
                      itemBuilder: (_, i) => i == 0 ? FranjaSinConexion(f) : FilaPlato(platos[i - 1], conLocal: true),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }
}
