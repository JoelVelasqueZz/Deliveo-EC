import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/menu.dart';
import '../datos/tienda.dart';
import '../piezas/cupon.dart';
import 'restaurante.dart';

class PantallaPromociones extends StatefulWidget {
  const PantallaPromociones({super.key});

  @override
  State<PantallaPromociones> createState() => _PantallaPromocionesState();
}

class _PantallaPromocionesState extends State<PantallaPromociones> {
  late final _tienda = Tienda.de(context);
  late final _cupones = Cargador<List<Cupon>>(pedir: () => _tienda.api.get('/coupons/available'), leer: Cupon.de, respaldo: const Duration(minutes: 5));

  @override
  void initState() {
    super.initState();
    _cupones.empezar();
  }

  @override
  void dispose() {
    _cupones.dispose();
    super.dispose();
  }

  /// Queda puesto para cuando pague, y lleva a donde sirve.
  void _usar(Cupon c) {
    _tienda.cupon = c.codigo;
    _tienda.pestana.value = 0;
    final navegador = Navigator.of(context)..popUntil((r) => r.isFirst);
    avisar('Al pagar ya estará puesto ${c.codigo}', TipoAviso.bien);
    if (c.restaurante != null) navegador.push(MaterialPageRoute<void>(builder: (_) => PantallaRestaurante.de(c.restaurante!, c.restauranteNombre ?? '')));
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Column(
      children: [
        const BarraArriba(titulo: 'Promociones', volver: true),
        Expanded(
          child: ListenableBuilder(
            listenable: _cupones,
            builder: (context, _) {
              final todos = _cupones.datos;
              if (todos == null) {
                return _cupones.error == null ? const Cargando('Buscando promociones...') : Center(child: NoCargo(_cupones, titulo: 'No se pudieron cargar'));
              }
              if (todos.isEmpty) {
                return const Vacio(icono: Trazo.cupon, titulo: 'No hay promociones en este momento', texto: 'Cuando haya una, la encontrarás aquí.');
              }
              String? quedan(Cupon c) =>
                  c.quedan != null && c.quedan! > 0 && c.quedan! < 10 ? (c.quedan == 1 ? 'Te queda 1 uso' : 'Te quedan ${c.quedan} usos') : null;
              String? usado(Cupon c) => c.usado > 0 ? 'Ya lo usaste ${cuantos(c.usado, 'vez', 'veces')}' : null;
              final grupos = [
                ('Para usar hoy', todos.where((c) => c.hoy && !c.agotado), (Cupon c) => [c.cuando, c.compraMinima, quedan(c), usado(c)]),
                ('Otros días', todos.where((c) => !c.hoy && !c.agotado), (Cupon c) => [c.cuando, c.vuelve, quedan(c), usado(c)]),
                ('Ya usados', todos.where((c) => c.agotado), (Cupon c) => ['Lo usaste ${c.usado} de ${cuantos(c.veces, 'vez', 'veces')}']),
              ];
              return ListView(
                padding: EdgeInsets.fromLTRB(margen, 0, margen, 24 + MediaQuery.viewPaddingOf(context).bottom),
                children: [
                  FranjaSinConexion(_cupones),
                  for (final (i, (titulo, suyos, detalles)) in grupos.indexed)
                    if (suyos.isNotEmpty) ...[
                      Padding(
                        padding: const EdgeInsets.only(top: 24, bottom: 4),
                        child: Semantics(header: true, child: Text(titulo, style: Letra.sansita(23))),
                      ),
                      for (final c in suyos)
                        Padding(
                          padding: const EdgeInsets.only(top: 12),
                          child: TalonCupon(
                            c,
                            apagado: i > 0,
                            copiar: i < 2,
                            detalles: detalles(c).nonNulls.toList(),
                            accion: i == 0 ? ('Usar', () => _usar(c)) : null,
                          ),
                        ),
                    ],
                ],
              );
            },
          ),
        ),
      ],
    ),
  );
}

/// Ofrece el cupón de la primera compra, una sola vez por cuenta. Devuelve el código si lo quiere usar.
Future<String?> ofrecerBienvenida(BuildContext context, Tienda tienda, {String? restaurante}) async {
  final usuario = tienda.api.usuario;
  if (usuario?.rol != 'customer') return null;
  final visto = 'visto_bienvenida_${usuario!.id}';
  try {
    if (await tienda.api.almacen.leer(visto) != null) return null;
    final cupon = Cupon.de(
      await tienda.api.get('/coupons/available'),
    ).where((c) => c.primeraCompra && !c.agotado && (restaurante == null || c.restaurante == null || c.restaurante == restaurante)).firstOrNull;
    // Solo si sigue en la misma pantalla: encima de otra cosa estorbaría
    if (cupon == null || !context.mounted || !(ModalRoute.of(context)?.isCurrent ?? false)) return null;
    await tienda.api.almacen.guardar(visto, 'si');
    if (!context.mounted) return null;
    return await abrirHoja<bool>(context, (_) => HojaBienvenida(cupon)) ?? false ? cupon.codigo : null;
  } on ErrorApi catch (e) {
    debugPrint('Sin cupón de bienvenida: ${e.estado}');
    return null;
  }
}

class HojaBienvenida extends StatelessWidget {
  const HojaBienvenida(this.cupon, {super.key});

  final Cupon cupon;

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: 'Tu primer pedido, con descuento',
    pie: [
      Boton('Ahora no', tipo: TipoBoton.borde, alTocar: () => Navigator.pop(context, false)),
      Boton('Usarlo', alTocar: () => Navigator.pop(context, true)),
    ],
    child: Pila(
      children: [
        Text('Gracias por crear tu cuenta. Si lo usas, ya estará puesto cuando pagues.', style: Letra.normal),
        TalonCupon(
          cupon,
          detalles: [
            ?cupon.compraMinima,
            if (cupon.tope > 0 && cupon.tipo == 'percentage') 'Descuento máximo de ${dinero(cupon.tope)}',
            if (cupon.vence != null) 'Válido hasta el ${fechaCorta(cupon.vence)}',
          ],
        ),
      ],
    ),
  );
}
