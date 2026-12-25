import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/menu.dart';
import '../datos/tienda.dart';
import '../piezas/estrellas.dart';
import '../piezas/foto.dart';
import 'pedido.dart';
import 'promociones.dart';
import 'restaurante.dart';

/// Lo primero que se ve: qué hay para comer.
class Restaurantes extends StatefulWidget {
  const Restaurantes({super.key});

  @override
  State<Restaurantes> createState() => _RestaurantesState();
}

class _RestaurantesState extends State<Restaurantes> {
  late final _tienda = Tienda.de(context);
  final _busqueda = TextEditingController();
  final _lista = ScrollController();
  Timer? _espera;
  String _tipo = '';
  bool _abiertos = false;
  late Cargador<Listado> _cargador;

  /// Los tipos de comida no cambian al filtrar.
  List<String> _tipos = const [];

  @override
  void initState() {
    super.initState();
    _cargador = _nuevo()..empezar();
  }

  @override
  void dispose() {
    _espera?.cancel();
    _busqueda.dispose();
    _lista.dispose();
    _cargador.dispose();
    super.dispose();
  }

  /// Abren, cierran y se ponen en pausa: se vuelve a preguntar cada minuto.
  Cargador<Listado> _nuevo() {
    final consulta = {
      if (_busqueda.text.trim().isNotEmpty) 'search': _busqueda.text.trim(),
      if (_tipo.isNotEmpty) 'cuisine': _tipo,
      if (_abiertos) 'open': 'true',
    };
    final ruta = Uri(path: '/menu/restaurants', queryParameters: consulta.isEmpty ? null : consulta).toString();
    return Cargador(pedir: () => _tienda.api.get(ruta), leer: Listado.new, alCargar: (l) => _tipos = l.tipos.isEmpty ? _tipos : l.tipos);
  }

  void _filtrar() {
    final antes = _cargador;
    setState(() => _cargador = _nuevo()..empezar());
    antes.dispose();
    if (_lista.hasClients) _lista.jumpTo(0);
  }

  void _alEscribir(String _) {
    setState(() {}); // el botón de borrar aparece con la primera letra
    _espera?.cancel();
    _espera = Timer(const Duration(milliseconds: 300), _filtrar);
  }

  void _limpiar() {
    _busqueda.clear();
    _tipo = '';
    _abiertos = false;
    _filtrar();
  }

  bool get _filtrando => _busqueda.text.trim().isNotEmpty || _tipo.isNotEmpty || _abiertos;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      ListenableBuilder(
        listenable: _tienda,
        builder: (context, _) => BarraArriba(
          cabeza: const Logo(tamano: 28),
          acciones: [
            if (_tienda.haySesion) ...[
              BotonIcono(Trazo.cupon, nombre: 'Promociones', alTocar: () => irA(context, const PantallaPromociones())),
              const CampanaCliente(),
            ],
          ],
          debajo: Padding(
            padding: const EdgeInsets.fromLTRB(margen, 0, margen, 12),
            child: _Buscador(control: _busqueda, alEscribir: _alEscribir, alBorrar: () => setState(() => _busqueda.clear()), filtrar: _filtrar),
          ),
        ),
      ),
      Expanded(
        child: ListenableBuilder(
          listenable: _cargador,
          builder: (context, _) {
            final datos = _cargador.datos;
            return RefreshIndicator(
              color: Colores.mora,
              backgroundColor: Colores.blanco,
              onRefresh: _cargador.cargar,
              child: CustomScrollView(
                controller: _lista,
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverToBoxAdapter(child: FranjaSinConexion(_cargador)),
                  const SliverToBoxAdapter(child: FranjaPedido()),
                  if (_busqueda.text.trim().isEmpty)
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(margen, 20, margen, 4),
                        child: Semantics(header: true, child: Text('¿Qué se te antoja?', style: Letra.sansita(28))),
                      ),
                    ),
                  SliverToBoxAdapter(
                    child: _Filtros(
                      tipos: _tipos,
                      tipo: _tipo,
                      abiertos: _abiertos,
                      alElegir: (t) {
                        _tipo = _tipo == t ? '' : t;
                        _filtrar();
                      },
                      alAbiertos: () {
                        _abiertos = !_abiertos;
                        _filtrar();
                      },
                    ),
                  ),
                  if (datos == null)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: _cargador.error == null
                          ? const Cargando('Buscando restaurantes...')
                          : NoCargo(_cargador, titulo: 'No pudimos cargar los restaurantes'),
                    )
                  else if (datos.restaurantes.isEmpty)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: Vacio(
                        icono: Trazo.buscar,
                        titulo: _filtrando ? 'No encontramos nada así' : 'Todavía no hay restaurantes',
                        texto: _filtrando ? 'Prueba con otra palabra o quita algún filtro.' : 'Vuelve en un rato.',
                        salida: _filtrando ? Boton('Quitar los filtros', ancho: false, tipo: TipoBoton.borde, alTocar: _limpiar) : null,
                      ),
                    )
                  else
                    SliverPadding(
                      padding: const EdgeInsets.fromLTRB(margen, 8, margen, 28),
                      sliver: SliverList.separated(
                        itemCount: datos.restaurantes.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 26),
                        itemBuilder: (_, i) => TarjetaRestaurante(datos.restaurantes[i]),
                      ),
                    ),
                ],
              ),
            );
          },
        ),
      ),
    ],
  );
}

class _Buscador extends StatelessWidget {
  const _Buscador({required this.control, required this.alEscribir, required this.alBorrar, required this.filtrar});

  final TextEditingController control;
  final ValueChanged<String> alEscribir;
  final VoidCallback alBorrar;
  final VoidCallback filtrar;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(color: Colores.panel, borderRadius: Radios.boton),
    child: Row(
      children: [
        const Padding(
          padding: EdgeInsets.only(left: 14),
          child: Icono(Trazo.buscar, color: Colores.gris, tamano: 22),
        ),
        Expanded(
          child: Semantics(
            label: 'Buscar restaurante o plato',
            child: TextField(
              controller: control,
              onChanged: alEscribir,
              textInputAction: TextInputAction.search,
              autocorrect: false,
              style: Letra.normal.copyWith(fontSize: 17),
              decoration: InputDecoration(
                isDense: true,
                border: InputBorder.none,
                contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 14),
                hintText: 'Un restaurante o un plato',
                hintStyle: Letra.asap(17, color: Colores.gris),
              ),
            ),
          ),
        ),
        if (control.text.isNotEmpty)
          BotonIcono(
            Trazo.cerrar,
            nombre: 'Borrar la búsqueda',
            color: Colores.gris,
            alTocar: () {
              alBorrar();
              filtrar();
            },
          ),
      ],
    ),
  );
}

class _Filtros extends StatelessWidget {
  const _Filtros({required this.tipos, required this.tipo, required this.abiertos, required this.alElegir, required this.alAbiertos});

  final List<String> tipos;
  final String tipo;
  final bool abiertos;
  final ValueChanged<String> alElegir;
  final VoidCallback alAbiertos;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    padding: const EdgeInsets.symmetric(horizontal: margen, vertical: 12),
    child: Row(
      children: [
        Ficha('Abiertos ahora', icono: Trazo.reloj, elegida: abiertos, alTocar: alAbiertos),
        for (final t in tipos)
          Padding(
            padding: const EdgeInsets.only(left: 8),
            child: Ficha(t, elegida: t == tipo, alTocar: () => alElegir(t)),
          ),
      ],
    ),
  );
}

class TarjetaRestaurante extends StatelessWidget {
  const TarjetaRestaurante(this.restaurante, {super.key});

  final Restaurante restaurante;

  @override
  Widget build(BuildContext context) {
    final r = restaurante;
    return Pulsable(
      alTocar: () => irA(context, PantallaRestaurante(r)),
      construir: (context, pulsado) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AnimatedScale(
            scale: pulsado ? 0.985 : 1,
            duration: Movimiento.de(context, 120),
            child: ClipRRect(
              borderRadius: Radios.ventana,
              child: AspectRatio(
                aspectRatio: 16 / 9,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Foto(r.imagen, nombre: r.nombre, tipo: r.tipo, apagada: !r.recibe),
                    if (!r.recibe) Positioned(left: 12, top: 12, child: Insignia(r.estado, tono: r.tono)),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: Text(r.nombre, style: Letra.sansita(21))),
              const SizedBox(width: 10),
              Padding(padding: const EdgeInsets.only(top: 2), child: Calificacion(r.nota, r.resenas)),
            ],
          ),
          const SizedBox(height: 3),
          if (r.coincidencias.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 3),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2),
                    child: Icono(Trazo.buscar, color: Colores.mora, tamano: 17),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(r.coincidencias.join(', '), style: Letra.asap(15, peso: 600, color: Colores.mora)),
                  ),
                ],
              ),
            ),
          Text(
            [
              if (r.tipo.isNotEmpty) r.tipo,
              '${r.minutos} min${r.ocupado ? ' (cocina ocupada)' : ''}',
              'envío ${dinero(r.envio)}',
              if (r.minimo > 0) 'mínimo ${dinero(r.minimo)}',
            ].join(', '),
            style: Letra.gris,
          ),
          if (!r.recibe && r.detalle.isNotEmpty) Text(r.detalle, style: Letra.asap(15, peso: 600)),
        ],
      ),
    );
  }
}

/// El pedido que está en marcha, a un toque desde la primera pantalla.
class FranjaPedido extends StatelessWidget {
  const FranjaPedido({super.key});

  @override
  Widget build(BuildContext context) {
    final tienda = Tienda.de(context);
    return ListenableBuilder(
      listenable: tienda,
      builder: (context, _) {
        final pedidos = tienda.pedidos;
        if (pedidos == null) return const SizedBox.shrink();
        return ListenableBuilder(
          listenable: pedidos,
          builder: (context, _) {
            final enCurso = tienda.enCurso;
            if (enCurso.isEmpty) return const SizedBox.shrink();
            // El que está más cerca de llegar es el que se quiere ver
            const cerca = ['delivering', 'ready', 'preparing', 'placed', 'confirmed', 'pending', 'scheduled'];
            final p = ([...enCurso]..sort((a, b) => cerca.indexOf(a.estado).compareTo(cerca.indexOf(b.estado)))).first;
            final otros = enCurso.length - 1;
            return Pulsable(
              alTocar: () => otros > 0 ? tienda.pestana.value = 1 : irA(context, PantallaPedido(p.id, desde: p)),
              construir: (context, pulsado) => Container(
                padding: const EdgeInsets.fromLTRB(margen, 12, 12, 12),
                decoration: BoxDecoration(
                  color: pulsado ? Colores.panel : Colores.blanco,
                  border: Border(
                    top: BorderSide(width: 4, color: p.filo.color),
                    bottom: const BorderSide(color: Colores.linea),
                  ),
                ),
                child: Row(
                  children: [
                    Icono(p.icono, color: Colores.mora, tamano: 26),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(p.titular, style: Letra.asap(17, peso: 700, alto: 1.25)),
                          Text([p.restauranteNombre, ?p.cuando].join('. '), style: Letra.asap(15, alto: 1.3, color: Colores.gris)),
                          if (otros > 0) Text('y ${cuantos(otros, 'pedido más', 'pedidos más')}', style: Letra.asap(15, peso: 600, color: Colores.mora)),
                        ],
                      ),
                    ),
                    const Icono(Trazo.derecha, color: Colores.gris),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }
}

/// La campana del cliente: un aviso lleva a su pedido.
class CampanaCliente extends StatelessWidget {
  const CampanaCliente({super.key});

  static const vacio = 'Aquí te contamos cómo avanza cada pedido.';
  static void abrir(BuildContext context, Notificacion n) {
    if (n.pedido != null) irA<void>(context, PantallaPedido(n.pedido!));
  }

  @override
  Widget build(BuildContext context) => const Campana(vacio: vacio, alAbrir: abrir);
}
