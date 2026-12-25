import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/entrega.dart';
import '../datos/reparto.dart';
import 'pedido.dart';
import 'ruta.dart';

/// Los pedidos listos que nadie lleva. Llegan solos.
class Disponibles extends StatelessWidget {
  const Disponibles(this.reparto, {super.key, required this.alAceptar});

  final Reparto reparto;
  final VoidCallback alAceptar;

  Future<void> _ver(BuildContext context, Entrega pedido) async {
    reparto.nuevos.remove(pedido.id);
    if (await irA<bool>(context, PantallaPedido(reparto, pedido)) ?? false) alAceptar();
  }

  @override
  Widget build(BuildContext context) {
    final cargador = reparto.disponibles;
    return ListenableBuilder(
      listenable: cargador,
      builder: (context, _) {
        final lista = cargador.datos;
        if (lista == null) {
          return cargador.error == null ? const Cargando('Buscando pedidos...') : NoCargo(cargador, titulo: 'No se pudieron cargar los pedidos');
        }
        return Column(
          children: [
            FranjaSinConexion(cargador),
            if (cargador.error == null) _EnLinea(Servicios.de(context).enVivo),
            if (Servicios.de(context).avisador.disponible) _Minimizada(reparto),
            Expanded(
              child: RefreshIndicator(
                color: Colores.mora,
                backgroundColor: Colores.blanco,
                onRefresh: cargador.cargar,
                child: lista.isEmpty
                    ? LayoutBuilder(
                        builder: (context, medida) => SingleChildScrollView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          child: ConstrainedBox(
                            constraints: BoxConstraints(minHeight: medida.maxHeight),
                            child: const Vacio(
                              icono: Trazo.moto,
                              titulo: 'No hay pedidos por ahora',
                              texto: 'En cuanto un restaurante tenga uno listo, lo verás aquí.',
                            ),
                          ),
                        ),
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(margen, 12, margen, 24),
                        itemCount: lista.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 16),
                        itemBuilder: (context, i) => CorrePorElRiel(
                          key: ValueKey(lista[i].id),
                          estado: lista[i].id,
                          alEntrar: reparto.nuevos.contains(lista[i].id),
                          child: _Disponible(lista[i], alTocar: () => _ver(context, lista[i])),
                        ),
                      ),
              ),
            ),
          ],
        );
      },
    );
  }
}

/// Si los pedidos llegan solos ahora mismo.
class _EnLinea extends StatelessWidget {
  const _EnLinea(this.enVivo);

  final EnVivo enVivo;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: enVivo.conectado,
    builder: (context, conectado, _) => Padding(
      padding: const EdgeInsets.fromLTRB(margen, 12, margen, 0),
      child: Row(
        children: [
          Container(
            width: 10,
            height: 10,
            decoration: BoxDecoration(
              color: conectado == false ? Colores.maracuya : (conectado == null ? Colores.borde : Colores.hoja),
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(switch (conectado) {
              true => 'En línea. Los pedidos llegan solos.',
              false => 'Conexión inestable. Se revisa cada minuto.',
              null => 'Conectando...',
            }, style: Letra.asap(15, peso: 500, alto: 1.3)),
          ),
        ],
      ),
    ),
  );
}

class _Minimizada extends StatelessWidget {
  const _Minimizada(this.reparto);

  final Reparto reparto;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: reparto,
    builder: (context, _) => MergeSemantics(
      child: GestureDetector(
        // También con el texto
        behavior: HitTestBehavior.opaque,
        onTap: () => reparto.recibirMinimizada(!reparto.minimizada),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(margen, 4, 12, 0),
          child: Row(
            children: [
              Expanded(child: Text('Recibir pedidos con la app minimizada', style: Letra.asap(15.5, peso: 600, alto: 1.3))),
              const SizedBox(width: 12),
              Switch(
                value: reparto.minimizada,
                onChanged: reparto.recibirMinimizada,
                activeTrackColor: Colores.mora,
                activeThumbColor: Colores.blanco,
                inactiveTrackColor: Colores.blanco,
                inactiveThumbColor: Colores.gris,
                trackOutlineColor: WidgetStatePropertyAll(reparto.minimizada ? Colores.mora : Colores.gris),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

/// La comanda entera se toca. Solo lleva lo que hace falta para decidir si vale la pena mirarla.
class _Disponible extends StatelessWidget {
  const _Disponible(this.pedido, {required this.alTocar});

  final Entrega pedido;
  final VoidCallback alTocar;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    construir: (context, pulsado) => AnimatedSlide(
      offset: Offset(0, pulsado ? 0.004 : 0),
      duration: Movimiento.de(context, 120),
      child: Comanda(
        filo: FiloComanda.nueva,
        relleno: 16,
        child: Pila(
          hueco: 12,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(pedido.local, style: Letra.asap(19, peso: 700, alto: 1.2)),
                      const SizedBox(height: 2),
                      Text(pedido.espera < 1 ? 'Acaba de estar listo' : 'Espera hace ${pedido.espera} min', style: Letra.gris),
                    ],
                  ),
                ),
                if (pedido.gana != null) ...[
                  const SizedBox(width: 12),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text('+${dinero(pedido.gana)}', style: Letra.cifra(30, color: Colores.hojaFuerte)),
                      Text('ganas', style: Letra.asap(13, alto: 1.2, color: Colores.gris)),
                    ],
                  ),
                ],
              ],
            ),
            Ruta(pedido),
            if (pedido.cobrar != null) Nota(pedido.pago, icono: Trazo.efectivo),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                Text('Ver y aceptar', style: Letra.asap(17, peso: 700, alto: 1.2, color: Colores.mora)),
                const SizedBox(width: 4),
                const Icono(Trazo.derecha, color: Colores.mora),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}
