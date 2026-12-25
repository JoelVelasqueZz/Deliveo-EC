import 'dart:async';

import 'package:flutter/material.dart';

import 'estilo.dart';
import 'icono.dart';
import 'piezas.dart';
import 'trazos.dart';

enum TipoAviso {
  error(Trazo.alerta, Colores.maracuya),
  bien(Trazo.listo, Colores.bienSobreTinta),
  info(Trazo.info, Colores.maracuya);

  const TipoAviso(this.icono, this.color);
  final Trazo icono;
  final Color color;
}

class _Aviso {
  _Aviso(this.texto, this.tipo);
  final String texto;
  final TipoAviso tipo;
}

final _avisos = ValueNotifier<List<_Aviso>>(const []);

/// Un mensaje corto que se va solo.
void avisar(String texto, [TipoAviso tipo = TipoAviso.error]) {
  final aviso = _Aviso(texto, tipo);
  // El mismo mensaje dos veces es uno
  final otros = _avisos.value.where((a) => a.texto != texto);
  _avisos.value = [...otros.skip(otros.length > 1 ? otros.length - 1 : 0), aviso];
  Timer(Duration(seconds: tipo == TipoAviso.error ? 7 : 4), () => _cerrar(aviso));
}

void _cerrar(_Aviso aviso) => _avisos.value = _avisos.value.where((a) => a != aviso).toList();

/// Quita todos: al cerrar la sesión o entre pruebas.
void quitarAvisos() => _avisos.value = const [];

/// Dibuja los avisos encima de todo, arriba: abajo taparían la acción de la pantalla.
class CapaDeAvisos extends StatelessWidget {
  const CapaDeAvisos({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      child,
      Positioned(
        left: 0,
        right: 0,
        top: 0,
        child: SafeArea(
          child: ValueListenableBuilder(
            valueListenable: _avisos,
            builder: (context, avisos, _) => Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
              child: Column(
                children: [for (final a in avisos) _FichaAviso(key: ObjectKey(a), aviso: a)],
              ),
            ),
          ),
        ),
      ),
    ],
  );
}

class _FichaAviso extends StatelessWidget {
  const _FichaAviso({super.key, required this.aviso});

  final _Aviso aviso;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: 1),
    duration: Movimiento.de(context, 180),
    curve: Movimiento.curva,
    builder: (context, t, hijo) => Opacity(
      opacity: t,
      child: Transform.translate(offset: Offset(0, -12 * (1 - t)), child: hijo),
    ),
    child: Dismissible(
      key: ObjectKey(aviso),
      direction: DismissDirection.up,
      onDismissed: (_) => _cerrar(aviso),
      child: Semantics(
        liveRegion: true,
        container: true,
        child: Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.fromLTRB(16, 4, 4, 4),
          decoration: const BoxDecoration(color: Colores.tinta, borderRadius: Radios.boton, boxShadow: sombra),
          child: Row(
            children: [
              Icono(aviso.tipo.icono, color: aviso.tipo.color),
              const SizedBox(width: 12),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  child: Text(aviso.texto, style: Letra.asap(16, peso: 500, alto: 1.35, color: Colores.blanco)),
                ),
              ),
              BotonIcono(Trazo.cerrar, nombre: 'Cerrar aviso', color: Colores.blanco, alTocar: () => _cerrar(aviso)),
            ],
          ),
        ),
      ),
    ),
  );
}
