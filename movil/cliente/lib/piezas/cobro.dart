import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/carrito.dart';
import '../datos/cotizador.dart';

/// El desglose de una cotización, tal como se cobrará.
class ResumenCobro extends StatelessWidget {
  const ResumenCobro(this.cotizador, {super.key, this.retiro = false});

  final Cotizador cotizador;
  final bool retiro;

  @override
  Widget build(BuildContext context) {
    final c = cotizador.actual;
    if (c == null) return Text(cotizador.calculando ? 'Calculando el total...' : 'Sin total por ahora', style: Letra.gris);
    final tasa = (c.tasa * 100).toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '');
    return AnimatedOpacity(
      opacity: cotizador.calculando ? 0.45 : 1,
      duration: Movimiento.de(context, 120),
      child: Column(
        children: [
          Fila('Subtotal', dinero(c.subtotal)),
          if (c.descuento > 0) Fila('Descuento (${c.codigoCupon})', dinero(-c.descuento)),
          Fila('IVA ($tasa %)', dinero(c.iva)),
          Fila('Envío', retiro ? 'Retiras en el local' : (c.envioGratis ? 'Gratis' : dinero(c.envio))),
          if (c.propina > 0) Fila('Propina', dinero(c.propina)),
          const SizedBox(height: 8),
          const LineaDeCorte(),
          const SizedBox(height: 8),
          Fila('Total', dinero(c.total), fuerte: true),
        ],
      ),
    );
  }
}

/// Lo que hay que saber antes de pagar: precios que cambiaron, algo agotado o un restaurante que ahora no recibe pedidos.
class AvisosCobro extends StatelessWidget {
  const AvisosCobro(this.cotizador, this.carrito, {super.key, this.alProgramar});

  final Cotizador cotizador;
  final Carrito carrito;

  /// Si solo falta la hora, se puede programar.
  final VoidCallback? alProgramar;

  @override
  Widget build(BuildContext context) {
    final c = cotizador.actual;
    final agotados = carrito.lineas.where((l) => cotizador.agotados.contains(l.id)).toList();
    final avisos = [
      if (cotizador.error != null)
        Mensaje(
          mensajeDe(cotizador.error!, 'No pudimos calcular el total. Inténtalo de nuevo en un momento.'),
          accion: agotados.isEmpty
              ? Boton('Intentar de nuevo', ancho: false, tipo: TipoBoton.borde, alTocar: cotizador.refrescar)
              : Pila(
                  hueco: 8,
                  alineado: CrossAxisAlignment.start,
                  children: [
                    for (final l in agotados)
                      Boton('Quitar ${l.nombre}', ancho: false, tipo: TipoBoton.borde, icono: Trazo.borrar, alTocar: () => carrito.cambiar(l.clave, 0)),
                  ],
                ),
        ),
      if (cotizador.cambios.isNotEmpty)
        Mensaje(
          'Cambió el precio de algo que tenías en el carrito.\n${cotizador.cambios.map((x) => '${x.nombre}: de ${dinero(x.antes)} a ${dinero(x.ahora)}').join('\n')}',
          tono: Tono.pide,
          icono: Trazo.info,
        ),
      if (c != null && !c.sePuede)
        Mensaje(
          c.motivo,
          tono: Tono.pide,
          accion: alProgramar != null && c.faltaHora ? Boton('Programar para más tarde', ancho: false, tipo: TipoBoton.borde, alTocar: alProgramar) : null,
        ),
    ];
    if (avisos.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(margen, 16, margen, 0),
      child: Pila(children: avisos),
    );
  }
}

/// Propina con botones y un monto libre.
class SelectorPropina extends StatefulWidget {
  const SelectorPropina({super.key, required this.valor, required this.alCambiar, this.conCero = true});

  final double valor;
  final ValueChanged<double> alCambiar;
  final bool conCero;

  static const maxima = 100.0;

  @override
  State<SelectorPropina> createState() => _SelectorPropinaState();
}

class _SelectorPropinaState extends State<SelectorPropina> {
  static const _sugeridas = [1.0, 2.0, 3.0];

  bool get _otra => widget.valor > 0 && !_sugeridas.contains(widget.valor);

  Future<void> _escribir() async {
    final monto = await abrirHoja<double>(context, (_) => _HojaMonto(_otra ? widget.valor : 0));
    if (monto != null) widget.alCambiar(monto);
  }

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: [
      if (widget.conCero) Ficha('Sin propina', elegida: widget.valor == 0, alTocar: () => widget.alCambiar(0)),
      for (final s in _sugeridas) Ficha('\$${s.toInt()}', elegida: widget.valor == s, alTocar: () => widget.alCambiar(s)),
      Ficha(_otra ? dinero(widget.valor) : 'Otra', elegida: _otra, alTocar: _escribir),
    ],
  );
}

class _HojaMonto extends StatefulWidget {
  const _HojaMonto(this.actual);

  final double actual;

  @override
  State<_HojaMonto> createState() => _HojaMontoState();
}

class _HojaMontoState extends State<_HojaMonto> {
  late final _monto = TextEditingController(text: widget.actual > 0 ? widget.actual.toStringAsFixed(2) : '');
  final _foco = FocusNode();
  String? _error;

  @override
  void initState() {
    super.initState();
    _foco.requestFocus();
  }

  @override
  void dispose() {
    _monto.dispose();
    _foco.dispose();
    super.dispose();
  }

  void _listo() {
    final n = double.tryParse(_monto.text.replaceAll(',', '.')) ?? 0;
    if (n <= 0 || n > SelectorPropina.maxima) return setState(() => _error = 'Escribe un monto entre \$0.01 y ${dinero(SelectorPropina.maxima)}');
    Navigator.pop(context, n);
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: 'Otra propina',
    pie: [Boton('Usar este monto', alTocar: _listo)],
    child: Campo(
      'Propina en dólares',
      control: _monto,
      foco: _foco,
      ejemplo: '4.50',
      error: _error,
      teclado: const TextInputType.numberWithOptions(decimal: true),
      formatos: [FilteringTextInputFormatter.allow(RegExp(r'^\d{0,3}([.,]\d{0,2})?'))],
      siguiente: false,
      alEnviar: _listo,
    ),
  );
}

/// Una línea del pago: qué es, lo que está elegido y un toque para cambiarlo.
class RenglonPago extends StatelessWidget {
  const RenglonPago({super.key, required this.icono, required this.nombre, required this.valor, this.detalle, this.pide = false, required this.alTocar});

  final Trazo icono;
  final String nombre;
  final String valor;
  final String? detalle;

  /// Falta elegirlo.
  final bool pide;
  final VoidCallback alTocar;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    construir: (context, pulsado) => Container(
      constraints: const BoxConstraints(minHeight: 70),
      color: pulsado ? Colores.panel : (pide ? Colores.maracuyaSuave : Colores.blanco),
      padding: const EdgeInsets.fromLTRB(margen, 12, 12, 12),
      child: Row(
        children: [
          Icono(icono, color: pide ? Colores.maracuyaTexto : Colores.mora, tamano: 24),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(nombre, style: Letra.asap(14, alto: 1.3, color: pide ? Colores.maracuyaTexto : Colores.gris)),
                Text(valor, style: Letra.asap(17, peso: 600, alto: 1.3, color: pide ? Colores.maracuyaTexto : Colores.tinta)),
                if (detalle != null) Text(detalle!, style: Letra.asap(15, alto: 1.35, color: Colores.gris)),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Icono(Trazo.derecha, color: pide ? Colores.maracuyaTexto : Colores.gris, tamano: 20),
        ],
      ),
    ),
  );
}
