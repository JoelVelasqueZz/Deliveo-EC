import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/carrito.dart';
import '../datos/cotizador.dart';
import '../datos/tienda.dart';
import '../piezas/cobro.dart';
import '../piezas/entrada.dart';
import '../piezas/foto.dart';
import 'pagar.dart';
import 'restaurante.dart';

class PantallaCarrito extends StatefulWidget {
  const PantallaCarrito({super.key});

  @override
  State<PantallaCarrito> createState() => _PantallaCarritoState();
}

class _PantallaCarritoState extends State<PantallaCarrito> {
  late final _tienda = Tienda.de(context);

  /// Sin cuenta no hay total: el servidor solo cotiza a quien puede pedir.
  late final _cotizador = _tienda.haySesion ? Cotizador(_tienda.api, _tienda.carrito) : null;

  @override
  void dispose() {
    _cotizador?.dispose();
    super.dispose();
  }

  Future<void> _vaciar() async {
    if (await preguntar(context, '¿Vaciar tu carrito?', confirmar: 'Vaciar', cancelar: 'Dejarlo igual', peligro: true)) _tienda.carrito.vaciar();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListenableBuilder(
      listenable: Listenable.merge([_tienda.carrito, _cotizador]),
      builder: (context, _) {
        final carrito = _tienda.carrito;
        final r = carrito.restaurante;
        final total = _cotizador?.actual?.total;
        return Column(
          children: [
            BarraArriba(
              titulo: 'Tu carrito',
              volver: true,
              acciones: [if (!carrito.vacio) BotonIcono(Trazo.borrar, nombre: 'Vaciar el carrito', color: Colores.gris, alTocar: _vaciar)],
            ),
            Expanded(
              child: r == null
                  ? Center(
                      child: SingleChildScrollView(
                        child: Vacio(
                          icono: Trazo.bolsa,
                          titulo: 'Tu carrito está vacío',
                          texto: 'Elige un restaurante y agrega lo que se te antoje.',
                          salida: Boton(
                            'Ver restaurantes',
                            ancho: false,
                            alTocar: () {
                              _tienda.pestana.value = 0;
                              Navigator.of(context).popUntil((ruta) => ruta.isFirst);
                            },
                          ),
                        ),
                      ),
                    )
                  : ListView(
                      padding: const EdgeInsets.only(bottom: 28),
                      children: [
                        if (_cotizador != null) AvisosCobro(_cotizador, carrito),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(margen, 20, margen, 12),
                          child: Semantics(header: true, child: Text(r.nombre, style: Letra.sansita(24))),
                        ),
                        DecoratedBox(
                          decoration: const BoxDecoration(
                            color: Colores.blanco,
                            border: Border.symmetric(horizontal: BorderSide(color: Colores.linea)),
                          ),
                          child: Column(
                            children: [
                              for (final l in carrito.lineas) ...[_FilaCarrito(l, carrito), const Divider(height: 1, indent: margen, color: Colores.linea)],
                              Boton(
                                'Agregar algo más',
                                icono: Trazo.mas,
                                tipo: TipoBoton.fantasma,
                                alTocar: () => irA(context, PantallaRestaurante.de(r.id, r.nombre)),
                              ),
                            ],
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(margen, 24, margen, 0),
                          child: Comanda(
                            child: Pila(
                              hueco: 12,
                              children: [
                                if (_cotizador == null) Fila('Subtotal', dinero(carrito.subtotal), fuerte: true) else ResumenCobro(_cotizador),
                                Text(
                                  _cotizador == null
                                      ? 'Entra para ver el total con impuestos y envío.'
                                      : 'Con envío a domicilio. Al pagar puedes elegir retiro, programarlo, dejar propina o usar un cupón.',
                                  style: Letra.gris,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
            ),
            if (r != null)
              PieFijo(
                child: _cotizador == null
                    ? Boton('Entrar para pedir', grande: true, alTocar: () => pedirEntrada(context, despues: (context) => irA(context, const PantallaPagar())))
                    // Un local cerrado no impide seguir: al pagar se puede programar
                    : Boton(
                        total == null ? 'Ir a pagar' : 'Ir a pagar, ${dinero(total)}',
                        grande: true,
                        alTocar: _cotizador.actual == null ? null : () => irA(context, const PantallaPagar()),
                      ),
              ),
          ],
        );
      },
    ),
  );
}

class _FilaCarrito extends StatelessWidget {
  const _FilaCarrito(this.linea, this.carrito);

  final Linea linea;
  final Carrito carrito;

  @override
  Widget build(BuildContext context) {
    final l = linea;
    return Padding(
      padding: const EdgeInsets.fromLTRB(margen, 14, margen, 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: Radios.boton,
            child: SizedBox.square(dimension: 72, child: Foto(l.imagen, nombre: l.nombre)),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(l.nombre, style: Letra.asap(17, peso: 600, alto: 1.25)),
                if (l.extras.isNotEmpty)
                  Text('con ${l.extras.map((e) => '${e.nombre} (+${dinero(e.precio)})').join(', ')}', style: Letra.asap(15, alto: 1.35, color: Colores.gris)),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    spacing: 12,
                    runSpacing: 8,
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Cantidad(valor: l.cantidad, minimo: 0, maximo: Carrito.maximo, de: l.nombre, alCambiar: (n) => carrito.cambiar(l.clave, n)),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(dinero(l.total), style: Letra.asap(17, peso: 700, cifras: true)),
                          if (l.cantidad > 1) Text('${dinero(l.unidad)} cada uno', style: Letra.asap(13, color: Colores.gris)),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
