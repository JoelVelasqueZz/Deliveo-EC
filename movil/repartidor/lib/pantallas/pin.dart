import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/entrega.dart';
import '../datos/reparto.dart';

/// El PIN que dicta el cliente, con teclas grandes en la mitad de abajo.
/// Hay que tocar "Entregar": los intentos son cinco y un dedo gordo no debería gastar uno.
class HojaPin extends StatefulWidget {
  const HojaPin(this.reparto, this.entrega, {super.key});

  final Reparto reparto;
  final Entrega entrega;

  @override
  State<HojaPin> createState() => _HojaPinState();
}

class _HojaPinState extends State<HojaPin> {
  static const _largo = 4;

  String _pin = '';
  String? _error;
  bool _enviando = false;

  void _escribir(String n) {
    if (_enviando || _pin.length == _largo) return;
    HapticFeedback.selectionClick();
    setState(() {
      _pin += n;
      _error = null;
    });
  }

  void _borrar() {
    if (_enviando || _pin.isEmpty) return;
    HapticFeedback.selectionClick();
    setState(() => _pin = _pin.substring(0, _pin.length - 1));
  }

  Future<void> _entregar() async {
    if (_enviando || _pin.length != _largo) return;
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      await widget.reparto.entregar(widget.entrega, _pin);
      if (mounted) Navigator.pop(context, true);
    } on Duda {
      if (mounted) Navigator.pop(context, false); // la entrega explica qué pasó
    } on ErrorApi catch (error) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      final actual = widget.reparto.entregas.datos?.where((x) => x.id == widget.entrega.id).firstOrNull;
      if (actual == null || actual.pinBloqueado) {
        if (actual == null) avisar(mensajeDe(error, 'No se pudo confirmar la entrega'));
        return Navigator.pop(context, false);
      }
      setState(() {
        _enviando = false;
        _error = mensajeDe(error, 'No se pudo confirmar la entrega');
        if (error is! SinConexion) _pin = '';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final cobrar = widget.entrega.cobrar;
    // En un celular bajo, teclas un poco más cortas y letra con tope: el cobro, el error y Entregar caben sin desplazar
    final bajo = MediaQuery.sizeOf(context).height < 700;
    final alto = bajo ? 52.0 : 60.0;
    return PopScope(
      canPop: !_enviando,
      child: SinArrastre(
        activo: _enviando,
        child: MediaQuery.withClampedTextScaling(
          maxScaleFactor: bajo ? 1.15 : 1.3,
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(margen, 10, margen, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Semantics(
                          header: true,
                          child: Text('PIN de ${widget.entrega.cliente?.split(' ').first ?? 'entrega'}', style: Letra.asap(21, peso: 700, alto: 1.2)),
                        ),
                      ),
                      BotonIcono(Trazo.cerrar, nombre: 'Cerrar', alTocar: _enviando ? null : () => Navigator.pop(context, false)),
                    ],
                  ),
                  // Lo que puede crecer se desplaza; las teclas y Entregar se quedan siempre a la vista
                  Flexible(
                    child: SingleChildScrollView(
                      child: Column(
                        children: [
                          if (cobrar != null)
                            Padding(
                              padding: const EdgeInsets.only(top: 6),
                              child: Nota('Cobra ${dinero(cobrar)} antes de entregar', icono: Trazo.efectivo, grande: true),
                            ),
                          const SizedBox(height: 14),
                          _Casillas(_pin, mal: _error != null),
                          // Siempre ocupa su sitio: las teclas no se mueven debajo del dedo
                          ConstrainedBox(
                            constraints: const BoxConstraints(minHeight: 44),
                            child: Center(
                              child: Semantics(
                                liveRegion: true,
                                child: Text(
                                  _error ?? 'Pídeselo al cliente. Lo ve en su pedido.',
                                  textAlign: TextAlign.center,
                                  style: Letra.asap(16, peso: _error == null ? 400 : 600, alto: 1.25, color: _error == null ? Colores.gris : Colores.rojo),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  for (final fila in const ['123', '456', '789', ' 0<'])
                    Row(
                      children: [
                        for (final t in fila.split(''))
                          Expanded(
                            child: Padding(
                              padding: const EdgeInsets.all(4),
                              child: switch (t) {
                                ' ' => SizedBox(height: alto),
                                '<' => _Tecla(
                                  alto: alto,
                                  nombre: 'Borrar',
                                  alTocar: _pin.isEmpty || _enviando ? null : _borrar,
                                  child: Icono(Trazo.atras, tamano: 28, color: _pin.isEmpty ? Colores.borde : Colores.tinta),
                                ),
                                _ => _Tecla(
                                  alto: alto,
                                  nombre: t,
                                  alTocar: _enviando ? null : () => _escribir(t),
                                  child: Text(t, textScaler: TextScaler.noScaling, style: Letra.asap(30, peso: 600, alto: 1, cifras: true)),
                                ),
                              },
                            ),
                          ),
                      ],
                    ),
                  const SizedBox(height: 10),
                  Boton('Entregar', grande: true, alTocar: _pin.length == _largo ? _entregar : null, ocupado: _enviando ? 'Comprobando...' : null),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Tecla extends StatelessWidget {
  const _Tecla({required this.alto, required this.nombre, required this.alTocar, required this.child});

  final double alto;
  final String nombre;
  final VoidCallback? alTocar;
  final Widget child;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    etiqueta: nombre,
    construir: (context, pulsado) => Container(
      height: alto,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: pulsado ? Colores.foco : Colores.panel, borderRadius: Radios.boton),
      child: child,
    ),
  );
}

class _Casillas extends StatelessWidget {
  const _Casillas(this.pin, {required this.mal});

  final String pin;
  final bool mal;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'PIN: ${pin.isEmpty ? 'vacío' : pin.split('').join(' ')}',
    excludeSemantics: true,
    child: Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        for (var i = 0; i < _HojaPinState._largo; i++)
          Container(
            width: 58,
            height: 64,
            margin: const EdgeInsets.symmetric(horizontal: 5),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: Colores.blanco,
              borderRadius: Radios.boton,
              border: Border.all(width: i == pin.length ? 2.5 : 1.5, color: mal ? Colores.rojo : (i == pin.length ? Colores.mora : Colores.lineaCampo)),
            ),
            child: Text(i < pin.length ? pin[i] : '', textScaler: TextScaler.noScaling, style: Letra.cifra(36)),
          ),
      ],
    ),
  );
}
