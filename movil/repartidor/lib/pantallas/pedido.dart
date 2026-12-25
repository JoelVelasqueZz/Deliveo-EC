import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/entrega.dart';
import '../datos/reparto.dart';
import 'ruta.dart';

/// Decidir: cuánto se gana, de dónde a dónde, qué se cobra. Y deslizar para llevarlo.
class PantallaPedido extends StatefulWidget {
  const PantallaPedido(this.reparto, this.pedido, {super.key});

  final Reparto reparto;
  final Entrega pedido;

  @override
  State<PantallaPedido> createState() => _PantallaPedidoState();
}

class _PantallaPedidoState extends State<PantallaPedido> {
  String? _error;

  /// Ya no se puede llevar: lo que dijo el servidor.
  String? _perdido;
  bool _aceptando = false;
  bool _mirando = false;

  @override
  void initState() {
    super.initState();
    widget.reparto
      ..disponibles.addListener(_alCambiar)
      ..entregas.addListener(_alCambiar)
      ..addListener(_alCambiar);
  }

  @override
  void dispose() {
    widget.reparto
      ..disponibles.removeListener(_alCambiar)
      ..entregas.removeListener(_alCambiar)
      ..removeListener(_alCambiar);
    super.dispose();
  }

  bool get _sigue => widget.reparto.disponibles.datos?.any((e) => e.id == widget.pedido.id) ?? true;
  bool get _esMio => widget.reparto.entregas.datos?.any((e) => e.id == widget.pedido.id) ?? false;

  /// Mientras se mira, otro repartidor puede tomarlo: se dice en vez de dejar deslizar en vano.
  /// Antes se comprueba que no sea suyo: pudo quedar aceptado aunque la respuesta no volviera.
  Future<void> _alCambiar() async {
    if (_aceptando || _mirando || _perdido != null || widget.reparto.dudaDe(widget.pedido.id)) return;
    if (_esMio) return _yaEsMio();
    if (_sigue) return;
    _mirando = true;
    final entregas = widget.reparto.entregas;
    await entregas.cargar();
    _mirando = false;
    if (!mounted || _aceptando || _perdido != null) return;
    if (_esMio) return _yaEsMio();
    // Sin poder preguntar no se da por perdido: se vuelve a mirar con el siguiente aviso
    if (entregas.error == null) setState(() => _perdido = 'Otro repartidor lo tomó, o el restaurante lo canceló.');
  }

  void _yaEsMio() {
    if (!(ModalRoute.of(context)?.isCurrent ?? false)) return;
    avisar('Ya es tuyo: ${widget.pedido.numeroCorto}', TipoAviso.bien);
    Navigator.pop(context, true);
  }

  Future<bool> _aceptar() async {
    setState(() {
      _error = null;
      _aceptando = true;
    });
    try {
      await widget.reparto.aceptar(widget.pedido);
      if (mounted) Navigator.pop(context, true);
      return true;
    } on Duda {
      if (mounted) setState(() => _error = 'Se cortó la conexión y no sabemos si quedó aceptado. Lo comprobamos en cuanto vuelva: míralo en Entregas.');
    } on ErrorApi catch (error) {
      if (!mounted) return false;
      if (_esMio) {
        _yaEsMio();
        return true;
      }
      setState(
        () => error.estado == 400 || error.estado == 404 || error.estado == 409
            ? _perdido = mensajeDe(error, 'Ya no está disponible.')
            : _error = mensajeDe(error, 'No se pudo aceptar el pedido'),
      );
    } finally {
      if (mounted) setState(() => _aceptando = false);
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.pedido;
    if (_perdido != null) {
      return Scaffold(
        body: Column(
          children: [
            const BarraArriba(volver: true, titulo: ''),
            Expanded(
              child: Center(
                child: SingleChildScrollView(
                  child: Vacio(icono: Trazo.moto, titulo: 'Este pedido ya no está', texto: '${_perdido!} No tienes que hacer nada.'),
                ),
              ),
            ),
            PieFijo(child: Boton('Ver otros pedidos', grande: true, alTocar: () => Navigator.pop(context))),
          ],
        ),
      );
    }
    return PopScope(
      canPop: !_aceptando,
      child: Scaffold(
        body: Column(
          children: [
            BarraArriba(volver: true, titulo: p.local),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(margen, 16, margen, 24),
                children: [
                  if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: Mensaje(_error!)),
                  Comanda(
                    filo: FiloComanda.nueva,
                    child: Pila(
                      children: [
                        if (p.gana != null)
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text('+${dinero(p.gana)}', style: Letra.cifra(48, color: Colores.hojaFuerte)),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Padding(
                                  padding: const EdgeInsets.only(bottom: 5),
                                  child: Text(
                                    p.propina > 0 ? 'Envío ${dinero(p.envio)} y propina ${dinero(p.propina)}' : 'ganas por el envío',
                                    style: Letra.asap(15, alto: 1.3, color: Colores.gris),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        const Divider(height: 1, color: Colores.linea),
                        Ruta(p, grande: true),
                        if (p.cobrar != null) Nota(p.pago, icono: Trazo.efectivo, grande: true),
                        if (p.programado != null) Nota('Programado para ${diaYHora(p.programado)}', icono: Trazo.calendario),
                        if (p.cobrar == null) Dato(Trazo.tarjeta, p.pago),
                        if (p.forma != null) Dato(p.forma!.icono, '${p.forma!.nombre}${p.conPin ? ', con PIN' : ''}'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            PieFijo(
              child: Pila(
                hueco: 8,
                children: [
                  Deslizar('Desliza para llevarlo', accion: 'Llevar este pedido', alCompletar: _aceptar, ocupado: 'Aceptando...', icono: Trazo.moto),
                  Text(
                    'Si lo aceptas, tienes que entregarlo: no se puede soltar.',
                    textAlign: TextAlign.center,
                    style: Letra.asap(14, alto: 1.3, color: Colores.gris),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
