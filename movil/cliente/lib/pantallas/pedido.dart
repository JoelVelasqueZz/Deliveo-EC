import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../datos/pedido.dart';
import '../datos/tienda.dart';
import '../piezas/despues.dart';
import '../piezas/imagen_privada.dart';
import '../piezas/platos_pedido.dart';
import '../piezas/seguimiento.dart';
import '../piezas/transferencia.dart';
import 'pago_tarjeta.dart';
import 'restaurante.dart';

/// Un pedido: qué está pasando, el PIN cuando hace falta y, al final, lo que sigue a la entrega.
class PantallaPedido extends StatefulWidget {
  const PantallaPedido(this.id, {super.key, this.desde, this.aviso, this.recien = false});

  final String id;

  /// Lo que ya se sabía por la lista. Sin conexión es lo único que hay, y ahí está el PIN.
  final Pedido? desde;

  /// Lo que pasó justo antes de llegar aquí, como un pago rechazado.
  final String? aviso;

  /// Acaba de hacerse: la comanda entra por el riel.
  final bool recien;

  @override
  State<PantallaPedido> createState() => _PantallaPedidoState();
}

class _PantallaPedidoState extends State<PantallaPedido> {
  late final _tienda = Tienda.de(context);
  late final _pedido = Cargador<Pedido>(
    pedir: () => _tienda.api.get('/orders/${widget.id}'),
    leer: (d) => Pedido((d['order'] as Map).cast()),
    enVivo: _tienda.servicios.enVivo,
    interesa: (e) => e.pedido == widget.id,
    alCargar: _alCargar,
  );
  late String? _aviso = widget.aviso;
  bool _ocupado = false;
  String? _estado;

  /// Se entregó mientras se miraba.
  bool _llego = false;
  final _arriba = ScrollController();
  Timer? _ofrecer;
  static const _archivos = MethodChannel('ec.deliveo/archivos'); // MainActivity.kt

  @override
  void initState() {
    super.initState();
    final guardado = widget.desde ?? _tienda.pedidos?.datos?.where((p) => p.id == widget.id).firstOrNull;
    if (guardado != null) {
      _pedido.datos = guardado;
      _pedido.actualizado = _tienda.pedidos?.actualizado;
      _estado = guardado.estado;
    }
    _pedido.empezar();
    _tienda.servicios.avisador
      ..aLaVista = widget.id
      ..quitar(widget.id);
    if (widget.recien) _ofrecer = Timer(const Duration(milliseconds: 1500), () => ofrecerAvisos(context));
  }

  @override
  void dispose() {
    _ofrecer?.cancel();
    if (_tienda.servicios.avisador.aLaVista == widget.id) _tienda.servicios.avisador.aLaVista = null;
    _pedido.dispose();
    _arriba.dispose();
    super.dispose();
  }

  void _alCargar(Pedido p) {
    // Cambió mientras se miraba: que se note en la mano, más fuerte cuando ya llegó
    if (_estado != null && _estado != p.estado) {
      _llego = p.entregado;
      p.entregado ? HapticFeedback.heavyImpact() : HapticFeedback.mediumImpact();
    }
    _estado = p.estado;
  }

  Future<void> _hacer(Future<void> Function() accion, String siFalla) async {
    setState(() {
      _ocupado = true;
      _aviso = null;
    });
    try {
      await accion();
    } on ErrorApi catch (e) {
      avisar(mensajeDe(e, siFalla));
    }
    await _pedido.cargar();
    unawaited(_tienda.pedidos?.cargar());
    if (mounted) setState(() => _ocupado = false);
  }

  Future<void> _renovarPin(Pedido p) async {
    final si =
        p.pinBloqueado ||
        await preguntar(context, '¿Generar otro PIN?', texto: 'El de ahora deja de servir.', confirmar: 'Generar otro', cancelar: 'Dejarlo igual');
    if (si && mounted) await _hacer(() => _tienda.api.post('/orders/${p.id}/pin'), 'No se pudo generar otro PIN');
  }

  Future<void> _pagar(Pedido p) async {
    setState(() => _aviso = null);
    await irA<bool>(
      context,
      PantallaPagoTarjeta(
        monto: () => p.total,
        alPagar: (tarjeta) async {
          await _tienda.api.post('/payments', {'order_id': p.id, 'payment_method': 'card', ...tarjeta});
          return true;
        },
      ),
    );
    await _pedido.cargar();
    unawaited(_tienda.pedidos?.cargar());
  }

  Future<void> _cancelar(Pedido p) async {
    if (!await cancelarPedido(context, p)) return;
    await _pedido.cargar();
    if (_arriba.hasClients) _arriba.jumpTo(0);
  }

  /// El mismo PDF que llega por correo. El teléfono pregunta dónde guardarlo y después lo abre.
  Future<void> _descargar(Pedido p) async {
    if (_ocupado) return;
    setState(() => _ocupado = true);
    try {
      final pdf = await _tienda.api.bajar('/orders/${p.id}/summary.pdf');
      final guardado = await _archivos.invokeMethod<bool>('guardarPdf', {'nombre': 'comprobante-${p.id.substring(0, 8).toUpperCase()}.pdf', 'contenido': pdf});
      if (guardado ?? false) avisar('Comprobante guardado', TipoAviso.bien);
    } on ErrorApi catch (e) {
      avisar(mensajeDe(e, 'No se pudo descargar el comprobante'));
    } on PlatformException catch (e) {
      debugPrint('No se guardó el PDF: ${e.code}');
      avisar('No se pudo guardar el comprobante');
    }
    if (mounted) setState(() => _ocupado = false);
  }

  Future<void> _recibido(Pedido p) async {
    if (await preguntar(context, '¿Recibiste tu pedido?', confirmar: 'Sí, lo recibí', cancelar: 'Todavía no') && mounted) {
      await _hacer(() => _tienda.api.patch('/orders/${p.id}/confirm-delivery'), 'No se pudo confirmar la entrega');
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListenableBuilder(
      listenable: _pedido,
      builder: (context, _) {
        final p = _pedido.datos;
        return Column(
          children: [
            BarraArriba(titulo: p == null ? 'Pedido' : 'Pedido ${p.numeroCorto}', volver: true),
            Expanded(
              child: p == null
                  ? (_pedido.error == null ? const Cargando('Cargando el pedido...') : Center(child: NoCargo(_pedido, titulo: 'No pudimos abrir este pedido')))
                  : RefreshIndicator(
                      color: Colores.mora,
                      backgroundColor: Colores.blanco,
                      onRefresh: _pedido.cargar,
                      child: SingleChildScrollView(
                        controller: _arriba,
                        physics: const AlwaysScrollableScrollPhysics(),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            FranjaSinConexion(_pedido),
                            Padding(
                              padding: const EdgeInsets.fromLTRB(margen, 20, margen, 32),
                              child: Pila(hueco: 18, children: _contenido(p)),
                            ),
                          ],
                        ),
                      ),
                    ),
            ),
            if (p != null && p.faltaPagar && p.metodo == MetodoPago.tarjeta)
              PieFijo(
                child: Boton('Pagar ${dinero(p.total)} con tarjeta', icono: Trazo.tarjeta, grande: true, alTocar: () => _pagar(p)),
              ),
          ],
        );
      },
    ),
  );

  List<Widget> _contenido(Pedido p) => [
    _Cabeza(p, llego: _llego),
    if (_aviso != null && p.faltaPagar) Mensaje(_aviso!),
    if (p.faltaPagar && p.metodo == MetodoPago.transferencia) DatosTransferencia(p, alSubir: _pedido.cargar),
    if (p.avance != null && !p.entregado || p.conPin)
      CorrePorElRiel(
        estado: p.estado,
        alEntrar: widget.recien,
        child: Comanda(
          filo: p.filo,
          talon: p.conPin ? TalonPin(p, ocupado: _ocupado, alRenovar: () => _renovarPin(p)) : null,
          child: Avance(p),
        ),
      ),
    if (p.enCamino && p.anterior) Boton('Ya lo recibí', grande: true, alTocar: () => _recibido(p), ocupado: _ocupado ? 'Un momento...' : null),
    if ((p.enCamino || p.estado == 'ready') && p.repartidor.isNotEmpty) _Repartidor(p),
    if (p.entregado && p.platos != null) ...[
      Calificar(p, alGuardar: _pedido.cargar),
      if (p.puedeDarPropina) DejarPropina(p, alPagar: _pedido.cargar),
      if (p.puedeReclamar || p.reclamo != null) VerReclamo(p, alCambiar: _pedido.cargar),
    ],
    if (p.terminado) PedirDeNuevo(p, tipo: p.entregado && p.resena == null ? TipoBoton.borde : TipoBoton.principal),
    _Detalles(p),
    _Compra(p),
    if (p.entregado) Boton('Descargar comprobante', icono: Trazo.descargar, tipo: TipoBoton.borde, alTocar: _ocupado ? null : () => _descargar(p)),
    Caja(
      child: Pila(
        children: [
          Semantics(header: true, child: Text('Lo que ha pasado', style: Letra.subtitulo)),
          Historia(p),
        ],
      ),
    ),
    if (p.sePuedeCancelar) Boton('Cancelar pedido', tipo: TipoBoton.peligroSuave, alTocar: _ocupado ? null : () => _cancelar(p)),
  ];
}

class _Cabeza extends StatelessWidget {
  const _Cabeza(this.pedido, {required this.llego});

  final Pedido pedido;

  /// Acaba de entregarse: la marca crece en vez de aparecer.
  final bool llego;

  @override
  Widget build(BuildContext context) {
    final p = pedido;
    return Semantics(
      liveRegion: true,
      container: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Flexible(child: Text(p.titular, style: Letra.sansita(30))),
              if (p.entregado)
                Padding(
                  padding: const EdgeInsets.only(left: 12),
                  child: TweenAnimationBuilder(
                    tween: Tween<double>(begin: llego ? 0 : 1, end: 1),
                    duration: Movimiento.de(context, 280),
                    curve: Movimiento.curva,
                    builder: (context, n, hijo) => Transform.scale(scale: n, child: hijo),
                    child: const DecoratedBox(
                      decoration: BoxDecoration(color: Colores.hoja, shape: BoxShape.circle),
                      child: Padding(
                        padding: EdgeInsets.all(6),
                        child: Icono(Trazo.listo, color: Colores.blanco, tamano: 18, grosor: 3),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          if (p.llega != null)
            Text.rich(
              TextSpan(
                text: p.retiro ? 'Estará listo ' : 'Llega ',
                children: [TextSpan(text: diaYHora(p.llega), style: Letra.asap(19, peso: 700))],
              ),
              style: Letra.asap(19, alto: 1.35),
            )
          else if (p.programado != null && !p.terminado)
            Text('Para ${diaYHora(p.programado)}', style: Letra.asap(19, peso: 600, alto: 1.35))
          else if (p.entregado)
            Text(mayuscula(diaYHora(p.entregadoEl)), style: Letra.asap(17, color: Colores.gris))
          else if (p.estado == 'placed')
            Text('En cuanto lo acepte te decimos a qué hora ${p.retiro ? 'estará listo' : 'llega'}.', style: Letra.asap(17, color: Colores.gris))
          else if (p.porQueSeCancelo != null)
            Text(p.porQueSeCancelo!, style: Letra.asap(17, alto: 1.35)),
        ],
      ),
    );
  }
}

class _Repartidor extends StatelessWidget {
  const _Repartidor(this.pedido);

  final Pedido pedido;

  Future<void> _llamar() async {
    try {
      if (await launchUrl(Uri(scheme: 'tel', path: pedido.telefonoRepartidor))) return;
    } on PlatformException catch (e) {
      debugPrint('Sin teléfono: ${e.code}');
    }
    avisar('No se pudo abrir el teléfono. El número es ${pedido.telefonoRepartidor}.');
  }

  @override
  Widget build(BuildContext context) {
    final letraGrande = MediaQuery.textScalerOf(context).scale(1) > 1.3;
    // Como en la web, el teléfono aparece cuando ya viene
    final llamar = pedido.enCamino && pedido.telefonoRepartidor.isNotEmpty
        ? Boton('Llamar', icono: Trazo.telefono, ancho: letraGrande, tipo: TipoBoton.borde, etiqueta: 'Llamar a ${pedido.repartidor}', alTocar: _llamar)
        : null;
    return Caja(
      child: Column(
        children: [
          Row(
            children: [
              Inicial(pedido.repartidor, tamano: 48),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(pedido.repartidor, style: Letra.asap(17, peso: 700, alto: 1.25)),
                    Text(pedido.enCamino ? 'Lleva tu pedido' : 'Va a recoger tu pedido', style: Letra.gris),
                  ],
                ),
              ),
              if (!letraGrande) ?llamar,
            ],
          ),
          if (letraGrande && llamar != null) Padding(padding: const EdgeInsets.only(top: 14), child: llamar),
        ],
      ),
    );
  }
}

/// A dónde va y cómo se paga.
class _Detalles extends StatelessWidget {
  const _Detalles(this.pedido);

  final Pedido pedido;

  @override
  Widget build(BuildContext context) {
    final p = pedido;
    return Caja(
      child: Pila(
        children: [
          _Detalle(p.retiro ? Trazo.tienda : Trazo.ubicacion, p.retiro ? 'Retiro en el local' : 'Entrega', [
            if (p.direccion.isEmpty) 'Dirección no especificada' else p.direccion,
            if (p.referencia.isNotEmpty) p.referencia,
            if (!p.retiro && p.forma != null) p.forma!.nombre,
            if (p.instrucciones.isNotEmpty) 'Para el repartidor: ${p.instrucciones}',
          ]),
          _Detalle(p.metodo?.icono ?? Trazo.tarjeta, 'Pago', [p.textoPago]),
          if (p.conComprobante)
            ImagenPrivada(texto: 'Ver el comprobante', leer: () => Tienda.de(context).api.bajar('/orders/${p.id}/receipt'), titulo: 'Tu comprobante'),
        ],
      ),
    );
  }
}

class _Detalle extends StatelessWidget {
  const _Detalle(this.icono, this.titulo, this.lineas);

  final Trazo icono;
  final String titulo;
  final List<String> lineas;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Icono(icono, color: Colores.mora, tamano: 24),
      const SizedBox(width: 14),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(titulo, style: Letra.fuerte),
            for (final (i, l) in lineas.indexed) Text(l, style: Letra.asap(16, alto: 1.35, color: i == 0 ? Colores.tinta : Colores.gris)),
          ],
        ),
      ),
    ],
  );
}

/// Qué se pidió y cuánto costó.
class _Compra extends StatelessWidget {
  const _Compra(this.pedido);

  final Pedido pedido;

  @override
  Widget build(BuildContext context) {
    final p = pedido;
    final descuento = numero(p.d['discount_amount']);
    return Comanda(
      child: Pila(
        children: [
          if (p.restauranteNombre.isNotEmpty)
            Wrap(
              spacing: 12,
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(p.restauranteNombre, style: Letra.sansita(21)),
                if (p.restaurante.isNotEmpty) Enlace('Ver el menú', alTocar: () => irA(context, PantallaRestaurante.de(p.restaurante, p.restauranteNombre))),
              ],
            ),
          if (p.platos != null) PlatosDePedido(p.platos!),
          if (p.nota.isNotEmpty) Nota(p.nota),
          const LineaDeCorte(),
          Column(
            children: [
              Fila('Subtotal', dinero(p.d['subtotal'])),
              if (descuento > 0) Fila('Descuento', dinero(-descuento)),
              Fila('IVA', dinero(p.d['tax'])),
              if (!p.retiro) Fila('Envío', dinero(p.d['delivery_fee'])),
              if (p.propina > 0) Fila('Propina', dinero(p.propina)),
              const SizedBox(height: 6),
              Fila('Total', dinero(p.total), fuerte: true),
            ],
          ),
          if (p.propinaPosterior > 0) Text('Después de la entrega dejaste ${dinero(p.propinaPosterior)} de propina, con tarjeta.', style: Letra.gris),
        ],
      ),
    );
  }
}
