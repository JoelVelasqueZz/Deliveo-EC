import 'dart:async';
import 'dart:math';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/menu.dart';
import '../datos/tienda.dart';
import '../piezas/carrito.dart';
import '../piezas/estrellas.dart';
import '../piezas/fila_plato.dart';
import '../piezas/foto.dart';
import 'plato.dart';

/// Un restaurante: su portada, sus datos y la carta, con las secciones siempre a mano.
class PantallaRestaurante extends StatefulWidget {
  const PantallaRestaurante(this.desde, {super.key});

  /// Lo que ya se sabía por la lista: se enseña mientras carga el resto.
  final Restaurante desde;

  /// Desde un pedido o un cupón solo se conocen el número y el nombre.
  static PantallaRestaurante de(String id, String nombre) =>
      PantallaRestaurante(Restaurante({'id': id, 'name': nombre, 'is_open': true, 'accepts_orders': true}));

  @override
  State<PantallaRestaurante> createState() => _PantallaRestauranteState();
}

class _PantallaRestauranteState extends State<PantallaRestaurante> {
  late final _api = Tienda.de(context).api;
  late final _carta = Cargador<Carta>(pedir: () => _api.get('/menu/restaurants/${widget.desde.id}'), leer: Carta.new);
  final _desplazar = ScrollController();
  final _pestanas = ScrollController();
  final _secciones = <GlobalKey>[];
  final _botones = <GlobalKey>[];
  int _actual = 0;
  bool _saltando = false;

  @override
  void initState() {
    super.initState();
    _carta.empezar();
    _desplazar.addListener(_seguir);
  }

  @override
  void dispose() {
    _carta.dispose();
    _desplazar.dispose();
    _pestanas.dispose();
    super.dispose();
  }

  /// Marca la sección que se está leyendo.
  void _seguir() {
    if (_saltando || _secciones.isEmpty) return;
    final limite = MediaQuery.viewPaddingOf(context).top + 60 + _Secciones.alto + 40;
    var i = 0;
    for (final (n, clave) in _secciones.indexed) {
      final caja = clave.currentContext?.findRenderObject() as RenderBox?;
      if (caja != null && caja.attached && caja.localToGlobal(Offset.zero).dy <= limite) i = n;
    }
    _marcar(i);
  }

  void _marcar(int i) {
    if (i == _actual) return;
    setState(() => _actual = i);
    final boton = _botones[i].currentContext;
    if (boton != null) unawaited(Scrollable.ensureVisible(boton, alignment: 0.3, duration: Movimiento.de(context, 180), curve: Movimiento.curva));
  }

  Future<void> _irA(int i) async {
    _saltando = true;
    _marcar(i);
    await Scrollable.ensureVisible(_secciones[i].currentContext!, duration: Movimiento.de(context, 260), curve: Movimiento.curva);
    _saltando = false;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colores.blanco,
    body: AnnotatedRegion<SystemUiOverlayStyle>(
      value: barrasDelSistema(sobreMora: false),
      child: SafeArea(
        bottom: false,
        child: ListenableBuilder(
          listenable: _carta,
          builder: (context, _) {
            final carta = _carta.datos;
            final r = carta?.restaurante ?? widget.desde;
            final noEsta = _carta.error is ErrorApi && (_carta.error! as ErrorApi).estado == 404;
            final secciones = carta?.secciones ?? const [];
            while (_secciones.length < secciones.length) {
              _secciones.add(GlobalKey());
              _botones.add(GlobalKey());
            }
            return Column(
              children: [
                Expanded(
                  child: CustomScrollView(
                    controller: _desplazar,
                    slivers: [
                      SliverPersistentHeader(pinned: true, delegate: _Portada(r, alto: min(230, MediaQuery.sizeOf(context).width * 0.56))),
                      SliverToBoxAdapter(child: FranjaSinConexion(_carta)),
                      SliverToBoxAdapter(child: _Datos(r)),
                      if (noEsta)
                        SliverToBoxAdapter(
                          child: Vacio(
                            icono: Trazo.tienda,
                            titulo: 'Este restaurante ya no está disponible',
                            salida: Boton('Ver otros', ancho: false, alTocar: () => Navigator.pop(context)),
                          ),
                        )
                      else if (carta == null)
                        SliverToBoxAdapter(
                          child: _carta.error == null
                              ? const Padding(padding: EdgeInsets.only(top: 40), child: Cargando('Cargando el menú...'))
                              : NoCargo(_carta, titulo: 'No pudimos cargar el menú'),
                        )
                      else if (secciones.isEmpty)
                        const SliverToBoxAdapter(
                          child: Vacio(icono: Trazo.plato, titulo: 'Este restaurante todavía no tiene platos'),
                        )
                      else ...[
                        if (secciones.length > 1)
                          SliverPersistentHeader(
                            pinned: true,
                            delegate: _Secciones([for (final s in secciones) s.nombre], claves: _botones, actual: _actual, control: _pestanas, alElegir: _irA),
                          ),
                        SliverToBoxAdapter(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              for (final (i, s) in secciones.indexed) ...[
                                Padding(
                                  key: _secciones[i],
                                  padding: const EdgeInsets.fromLTRB(margen, 24, margen, 6),
                                  child: Semantics(header: true, child: Text(s.nombre, style: Letra.sansita(23))),
                                ),
                                for (final (n, p) in s.platos.indexed) ...[
                                  if (n > 0) const Divider(height: 1, indent: margen, endIndent: margen, color: Colores.linea),
                                  FilaPlato(p),
                                ],
                              ],
                              _Resenas(r),
                              const SizedBox(height: 32),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                const BarraCarrito(),
              ],
            );
          },
        ),
      ),
    ),
  );
}

/// La foto, que al bajar se recoge en una barra con el nombre.
class _Portada extends SliverPersistentHeaderDelegate {
  _Portada(this.restaurante, {required this.alto});

  final Restaurante restaurante;
  final double alto;

  @override
  double get maxExtent => alto;
  @override
  double get minExtent => 60;

  @override
  Widget build(BuildContext context, double encogido, bool encima) {
    final r = restaurante;
    final cerca = ((encogido - (alto - 60 - 70)) / 70).clamp(0.0, 1.0);
    return Stack(
      fit: StackFit.expand,
      children: [
        ClipRect(
          child: OverflowBox(
            maxHeight: alto,
            alignment: Alignment.center,
            child: Foto(r.imagen, nombre: r.nombre, tipo: r.tipo, apagada: !r.recibe),
          ),
        ),
        Opacity(
          opacity: cerca,
          child: DecoratedBox(
            decoration: const BoxDecoration(
              color: Colores.blanco,
              border: Border(bottom: BorderSide(color: Colores.linea)),
            ),
            child: Align(
              alignment: Alignment.topLeft,
              child: Container(
                height: 60,
                padding: const EdgeInsets.fromLTRB(68, 0, margen, 0),
                alignment: Alignment.centerLeft,
                child: ExcludeSemantics(
                  child: MediaQuery.withClampedTextScaling(
                    maxScaleFactor: 1.3,
                    child: Text(r.nombre, maxLines: 1, overflow: TextOverflow.ellipsis, style: Letra.asap(20, peso: 700)),
                  ),
                ),
              ),
            ),
          ),
        ),
        Positioned(
          left: 10,
          top: 6,
          child: BotonSobreFoto(Trazo.atras, nombre: 'Volver', sombra: 1 - cerca, alTocar: () => Navigator.maybePop(context)),
        ),
      ],
    );
  }

  @override
  bool shouldRebuild(_Portada antes) => antes.restaurante != restaurante || antes.alto != alto;
}

class _Secciones extends SliverPersistentHeaderDelegate {
  _Secciones(this.nombres, {required this.claves, required this.actual, required this.control, required this.alElegir});

  static const alto = 52.0;

  final List<String> nombres;
  final List<GlobalKey> claves;
  final int actual;
  final ScrollController control;
  final ValueChanged<int> alElegir;

  @override
  double get maxExtent => alto;
  @override
  double get minExtent => alto;

  @override
  Widget build(BuildContext context, double encogido, bool encima) => Container(
    height: alto,
    decoration: const BoxDecoration(
      color: Colores.blanco,
      border: Border(bottom: BorderSide(color: Colores.linea)),
    ),
    child: MediaQuery.withClampedTextScaling(
      maxScaleFactor: 1.4,
      child: SingleChildScrollView(
        controller: control,
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 8),
        child: Row(
          children: [
            for (final (i, n) in nombres.indexed)
              Pulsable(
                key: claves[i],
                alTocar: () => alElegir(i),
                elegido: i == actual,
                construir: (context, pulsado) => Container(
                  height: alto - 1,
                  alignment: Alignment.center,
                  margin: const EdgeInsets.symmetric(horizontal: 10),
                  decoration: BoxDecoration(
                    border: Border(bottom: BorderSide(width: 3, color: i == actual ? Colores.mora : Colors.transparent)),
                  ),
                  child: Text(n, style: Letra.asap(16, peso: 600, alto: 1.2, color: i == actual ? Colores.mora : Colores.gris)),
                ),
              ),
          ],
        ),
      ),
    ),
  );

  @override
  bool shouldRebuild(_Secciones antes) => true;
}

class _Datos extends StatelessWidget {
  const _Datos(this.restaurante);

  final Restaurante restaurante;

  @override
  Widget build(BuildContext context) {
    final r = restaurante;
    return Padding(
      padding: const EdgeInsets.fromLTRB(margen, 18, margen, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(header: true, child: Text(r.nombre, style: Letra.sansita(29))),
          if (r.descripcion.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(r.descripcion, style: Letra.asap(16, color: Colores.gris)),
            ),
          if (r.minutos > 0) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 16,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Calificacion(r.nota, r.resenas),
                DatoCorto(Trazo.reloj, '${r.minutos} min${r.ocupado ? ' (cocina ocupada)' : ''}'),
                DatoCorto(Trazo.moto, 'Envío ${dinero(r.envio)}'),
                if (r.minimo > 0) DatoCorto(Trazo.bolsa, 'Mínimo ${dinero(r.minimo)}'),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Insignia(r.estado, tono: r.tono),
                const SizedBox(width: 10),
                Expanded(child: Text(r.detalle, style: Letra.menor)),
              ],
            ),
            if (r.horario.isNotEmpty || r.direccion.isNotEmpty)
              Enlace('Horario y dirección', alTocar: () => unawaited(abrirHoja<void>(context, (_) => _Horario(r)))),
          ],
          if (r.minutos > 0 && !r.recibe)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Mensaje(
                '${r.motivo.isEmpty ? 'Ahora no recibe pedidos' : r.motivo}.${r.horario.isEmpty ? '' : ' Puedes armar tu carrito y programar el pedido para más tarde.'}',
                tono: Tono.pide,
              ),
            ),
        ],
      ),
    );
  }
}

class _Horario extends StatelessWidget {
  const _Horario(this.restaurante);

  final Restaurante restaurante;

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: restaurante.nombre,
    child: Pila(
      children: [
        if (restaurante.direccion.isNotEmpty) Dato(Trazo.ubicacion, restaurante.direccion),
        if (restaurante.horario.isNotEmpty)
          Column(
            children: [
              for (final d in const [1, 2, 3, 4, 5, 6, 0]) Fila(Restaurante.dias[d], restaurante.turnosDe(d)),
            ],
          ),
      ],
    ),
  );
}

/// Lo que opinan los clientes. Si no responden, el menú se ve igual, sin esta parte.
class _Resenas extends StatefulWidget {
  const _Resenas(this.restaurante);

  final Restaurante restaurante;

  @override
  State<_Resenas> createState() => _ResenasState();
}

class _ResenasState extends State<_Resenas> {
  final _lista = <Resena>[];
  int _pagina = 0;
  int _paginas = 1;
  bool _cargando = false;

  @override
  void initState() {
    super.initState();
    _mas();
  }

  Future<void> _mas() async {
    if (_cargando) return;
    _cargando = true;
    try {
      final d = await Tienda.de(context).api.get('/reviews?restaurant_id=${widget.restaurante.id}&page=${_pagina + 1}');
      if (!mounted) return;
      setState(() {
        _pagina++;
        _paginas = numero(d['pages']).toInt();
        _lista.addAll(lista(d['reviews'], Resena.new));
      });
    } on ErrorApi catch (error) {
      if (_pagina > 0) avisar(mensajeDe(error, 'No se pudieron cargar más reseñas'));
    } finally {
      _cargando = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_lista.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(margen, 32, margen, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(header: true, child: Text('Reseñas', style: Letra.sansita(23))),
          for (final r in _lista) ...[
            const SizedBox(height: 16),
            FichaResena(r, restaurante: widget.restaurante.nombre),
            const SizedBox(height: 16),
            const Divider(height: 1, color: Colores.linea),
          ],
          if (_pagina < _paginas)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Boton('Ver más reseñas', tipo: TipoBoton.borde, alTocar: _mas),
            ),
        ],
      ),
    );
  }
}
