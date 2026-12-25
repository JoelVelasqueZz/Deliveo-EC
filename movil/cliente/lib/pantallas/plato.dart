import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/carrito.dart';
import '../datos/menu.dart';
import '../datos/tienda.dart';
import '../piezas/carrito.dart';
import '../piezas/entrada.dart';
import '../piezas/estrellas.dart';
import '../piezas/foto.dart';

void abrirPlato(BuildContext context, Plato plato) => unawaited(abrirHoja<void>(context, (_) => HojaPlato(plato)));

/// El plato entero: foto, qué lleva, extras y cuántos.
class HojaPlato extends StatefulWidget {
  const HojaPlato(this.plato, {super.key});

  final Plato plato;

  @override
  State<HojaPlato> createState() => _HojaPlatoState();
}

class _HojaPlatoState extends State<HojaPlato> {
  late final _tienda = Tienda.de(context);
  late Plato _plato = widget.plato;
  final _elegidos = <Extra>[];
  int _cantidad = 1;
  bool _cargando = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  /// Los extras solo vienen con la ficha del plato.
  Future<void> _cargar() async {
    try {
      final d = await _tienda.api.get('/menu/products/${widget.plato.id}');
      if (!mounted) return;
      setState(() {
        _plato = Plato((d['product'] as Map).cast(), categoria: widget.plato.categoria);
        _cargando = false;
      });
    } on ErrorApi catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _cargando = false;
      });
    }
  }

  Future<void> _agregar() async {
    if (await agregarAlCarrito(context, _plato, cantidad: _cantidad, extras: _elegidos) && mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final p = _plato;
    final yaNoEsta = _error is ErrorApi && (_error! as ErrorApi).estado == 404;
    final total = _elegidos.fold(p.precio, (suma, e) => suma + e.precio) * _cantidad;
    // Si no se supo de los extras, igual se puede pedir sin ellos
    final sePuede = !p.agotado && !yaNoEsta && !(_cargando && p.conExtras);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Flexible(
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Stack(
                  children: [
                    AspectRatio(
                      aspectRatio: 1.55,
                      child: Foto(p.imagen, nombre: p.nombre, tipo: p.categoria, apagada: p.agotado),
                    ),
                    Positioned(
                      top: 10,
                      right: 10,
                      child: BotonSobreFoto(Trazo.cerrar, nombre: 'Cerrar', alTocar: () => Navigator.pop(context)),
                    ),
                  ],
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 16, 18, 20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: Semantics(header: true, child: Text(p.nombre, style: tituloDe(context, 25))),
                            ),
                          ),
                          _Favorito(p),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Wrap(
                        spacing: 12,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(dinero(p.precio), style: Letra.asap(19, peso: 700, cifras: true)),
                          Calificacion(widget.plato.nota, widget.plato.resenas, vacio: null),
                        ],
                      ),
                      if (p.descripcion.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 10),
                          child: Text(p.descripcion, style: Letra.asap(16, alto: 1.45)),
                        ),
                      if (p.minutos > 0 || p.calorias > 0)
                        Padding(
                          padding: const EdgeInsets.only(top: 12),
                          child: Wrap(
                            spacing: 18,
                            runSpacing: 6,
                            children: [
                              if (p.minutos > 0) DatoCorto(Trazo.reloj, '${p.minutos} min de preparación'),
                              if (p.calorias > 0) DatoCorto(Trazo.llama, '${p.calorias} kcal'),
                            ],
                          ),
                        ),
                      if (p.extras.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        Semantics(header: true, child: Text('¿Le agregas algo?', style: Letra.subtitulo)),
                        const SizedBox(height: 4),
                        for (final e in p.extras)
                          _FilaExtra(
                            e,
                            marcado: _elegidos.contains(e),
                            alCambiar: () => setState(() => _elegidos.contains(e) ? _elegidos.remove(e) : _elegidos.add(e)),
                          ),
                      ] else if (_cargando && p.conExtras)
                        const Padding(
                          padding: EdgeInsets.only(top: 20),
                          child: Center(child: Giro(tamano: 26)),
                        ),
                      if (yaNoEsta)
                        const Padding(padding: EdgeInsets.only(top: 18), child: Mensaje('Este plato ya no está disponible'))
                      else if (p.agotado)
                        const Padding(
                          padding: EdgeInsets.only(top: 18),
                          child: Mensaje('Agotado por hoy', tono: Tono.pide),
                        )
                      else if (_error != null && p.conExtras)
                        Padding(
                          padding: const EdgeInsets.only(top: 18),
                          child: Mensaje(
                            'No pudimos cargar los extras. Puedes pedirlo sin ellos.',
                            tono: Tono.pide,
                            accion: Boton(
                              'Intentar de nuevo',
                              ancho: false,
                              tipo: TipoBoton.borde,
                              alTocar: () {
                                setState(() {
                                  _error = null;
                                  _cargando = true;
                                });
                                _cargar();
                              },
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        PieFijo(
          child: Row(
            children: [
              Cantidad(valor: _cantidad, maximo: Carrito.maximo, de: p.nombre, alCambiar: (n) => setState(() => _cantidad = n)),
              const SizedBox(width: 12),
              Expanded(child: Boton('Agregar ${dinero(total)}', grande: true, alTocar: sePuede ? _agregar : null)),
            ],
          ),
        ),
      ],
    );
  }
}

class _FilaExtra extends StatelessWidget {
  const _FilaExtra(this.extra, {required this.marcado, required this.alCambiar});

  final Extra extra;
  final bool marcado;
  final VoidCallback alCambiar;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Casilla('${extra.nombre} (+${dinero(extra.precio)})', marcada: marcado, alCambiar: (_) => alCambiar()),
      ),
    ],
  );
}

class _Favorito extends StatelessWidget {
  const _Favorito(this.plato);

  final Plato plato;

  @override
  Widget build(BuildContext context) {
    final tienda = Tienda.de(context);
    return ListenableBuilder(
      listenable: Listenable.merge([tienda, tienda.favoritos]),
      builder: (context, _) {
        final es = tienda.esFavorito(plato.id);
        return Pulsable(
          alTocar: () => tienda.haySesion ? tienda.alternarFavorito(plato) : pedirEntrada(context),
          etiqueta: es ? 'Quitar de favoritos' : 'Guardar en favoritos',
          elegido: es,
          construir: (context, pulsado) => SizedBox.square(
            dimension: 48,
            child: Center(
              child: AnimatedScale(
                scale: pulsado ? 0.8 : 1,
                duration: Movimiento.de(context, 140),
                curve: Movimiento.curva,
                child: Icono(es ? Trazo.corazonLleno : Trazo.corazon, color: Colores.mora, tamano: 28),
              ),
            ),
          ),
        );
      },
    );
  }
}

/// Un botón blanco encima de una foto: se ve sobre cualquiera.
class BotonSobreFoto extends StatelessWidget {
  const BotonSobreFoto(this.icono, {super.key, required this.nombre, required this.alTocar, this.sombra = 1});

  final Trazo icono;
  final String nombre;
  final VoidCallback alTocar;

  /// De 0 a 1: sobre una barra blanca no hace falta.
  final double sombra;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: Colores.blanco,
      borderRadius: Radios.boton,
      boxShadow: [BoxShadow(color: Color.fromRGBO(0, 0, 0, 0.2 * sombra), blurRadius: 6, offset: const Offset(0, 1))],
    ),
    child: BotonIcono(icono, nombre: nombre, alTocar: alTocar),
  );
}

/// Un dato con su icono que ocupa solo lo suyo.
class DatoCorto extends StatelessWidget {
  const DatoCorto(this.icono, this.texto, {super.key});

  final Trazo icono;
  final String texto;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icono(icono, color: Colores.gris, tamano: 18),
      const SizedBox(width: 6),
      Flexible(child: Text(texto, style: Letra.gris)),
    ],
  );
}
