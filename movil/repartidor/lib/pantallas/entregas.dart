import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/entrega.dart';
import '../datos/reparto.dart';
import 'entrega.dart';
import 'inicio.dart';

/// Lo que lleva. Con un solo pedido se ve ese; con varios, primero la lista.
class Entregas extends StatelessWidget {
  const Entregas(this.reparto, {super.key, required this.alEntregar, required this.alBuscar});

  final Reparto reparto;
  final Future<void> Function(Entrega entrega) alEntregar;
  final VoidCallback alBuscar;

  @override
  Widget build(BuildContext context) {
    final cargador = reparto.entregas;
    return ListenableBuilder(
      listenable: cargador,
      builder: (context, _) {
        final lista = cargador.datos;
        if (lista == null) {
          return cargador.error == null ? const Cargando('Cargando tus entregas...') : NoCargo(cargador, titulo: 'No se pudieron cargar tus entregas');
        }
        return Column(
          children: [
            FranjaSinConexion(cargador),
            Expanded(
              child: switch (lista) {
                [] => Center(
                  child: SingleChildScrollView(
                    child: Vacio(
                      icono: Trazo.moto,
                      titulo: 'No llevas ningún pedido',
                      texto: 'Acepta uno y aquí verás la ruta, el teléfono del cliente y lo que hay que cobrar.',
                      salida: Boton('Ver pedidos disponibles', ancho: false, alTocar: alBuscar),
                    ),
                  ),
                ),
                [final sola] => VistaEntrega(reparto, sola, key: ValueKey(sola.id), alEntregar: alEntregar, sobreBarra: true),
                _ => ListView.separated(
                  padding: const EdgeInsets.fromLTRB(margen, 16, margen, 24),
                  itemCount: lista.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 16),
                  itemBuilder: (context, i) =>
                      _EnLista(lista[i], alTocar: () => irA<void>(context, PantallaEntrega(reparto, lista[i].id, alEntregar: alEntregar))),
                ),
              },
            ),
          ],
        );
      },
    );
  }
}

class _EnLista extends StatelessWidget {
  const _EnLista(this.e, {required this.alTocar});

  final Entrega e;
  final VoidCallback alTocar;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    construir: (context, pulsado) => Comanda(
      filo: e.enCamino ? FiloComanda.activa : FiloComanda.lista,
      relleno: 16,
      child: Pila(
        hueco: 10,
        children: [
          Row(
            children: [
              Insignia(e.enCamino ? 'En camino' : 'Por recoger', tono: e.enCamino ? Tono.mora : Tono.bien),
              const Spacer(),
              NumeroPedido(e.numeroCorto, tamano: 20),
              const SizedBox(width: 6),
              const Icono(Trazo.derecha, color: Colores.mora),
            ],
          ),
          Text(e.enCamino ? e.destino : e.local, style: Letra.asap(21, peso: 700, alto: 1.25)),
          Text(e.enCamino ? (e.referencia ?? e.cliente ?? '') : (e.direccionLocal ?? ''), style: Letra.asap(16, alto: 1.35)),
          if (e.cobrar != null) Nota(e.pago, icono: Trazo.efectivo),
        ],
      ),
    ),
  );
}

/// Una entrega entre varias, en su propia pantalla.
class PantallaEntrega extends StatelessWidget {
  const PantallaEntrega(this.reparto, this.id, {super.key, required this.alEntregar});

  final Reparto reparto;
  final String id;
  final Future<void> Function(Entrega entrega) alEntregar;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListenableBuilder(
      listenable: reparto.entregas,
      builder: (context, _) {
        final e = reparto.entregas.datos?.where((x) => x.id == id).firstOrNull;
        return Column(
          children: [
            BarraArriba(volver: true, titulo: e == null ? '' : (e.enCamino ? 'En camino' : 'Por recoger')),
            FranjaSinConexion(reparto.entregas),
            Expanded(
              child: e == null
                  ? Vacio(
                      icono: Trazo.listo,
                      titulo: 'Este pedido ya no está en tus entregas',
                      salida: Boton('Volver', ancho: false, alTocar: () => Navigator.pop(context)),
                    )
                  : VistaEntrega(
                      reparto,
                      e,
                      alEntregar: (entrega) async {
                        Navigator.pop(context);
                        await alEntregar(entrega);
                      },
                    ),
            ),
          ],
        );
      },
    ),
  );
}
