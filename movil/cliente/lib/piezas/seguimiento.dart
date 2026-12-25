import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/pedido.dart';
import '../datos/tienda.dart';
import '../pantallas/carrito.dart';

/// Por dónde va el pedido, de un vistazo.
class Avance extends StatelessWidget {
  const Avance(this.pedido, {super.key});

  final Pedido pedido;

  @override
  Widget build(BuildContext context) {
    final a = pedido.avance;
    if (a == null) return const SizedBox.shrink();
    return Semantics(
      label: 'Estado: ${pedido.estadoCorto}, paso ${a.actual + 1} de ${a.nombres.length}',
      excludeSemantics: true,
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.15,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final (i, nombre) in a.nombres.indexed)
              Expanded(
                child: Padding(
                  padding: EdgeInsets.only(left: i > 0 ? 5 : 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      AnimatedContainer(
                        duration: Movimiento.de(context, 260),
                        height: 7,
                        decoration: BoxDecoration(
                          color: i < a.actual || pedido.entregado ? Colores.hoja : (i == a.actual ? Colores.maracuya : Colores.linea),
                          borderRadius: const BorderRadius.all(Radius.circular(2)),
                        ),
                      ),
                      const SizedBox(height: 6),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          nombre,
                          style: Letra.asap(13, peso: i == a.actual ? 700 : 500, ancho: 88, alto: 1.2, color: i <= a.actual ? Colores.tinta : Colores.gris),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// El talón de la comanda: el PIN que se dicta al recibir. Crece cuando llega el momento de usarlo.
class TalonPin extends StatelessWidget {
  const TalonPin(this.pedido, {super.key, required this.alRenovar, required this.ocupado});

  final Pedido pedido;
  final VoidCallback? alRenovar;
  final bool ocupado;

  @override
  Widget build(BuildContext context) {
    final p = pedido;
    final quien = p.retiro ? 'al restaurante cuando retires tu pedido' : 'al repartidor cuando tengas tu pedido en la mano';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(header: true, child: Text('Tu PIN de entrega', style: Letra.asap(17, peso: 700, alto: 1.25))),
        const SizedBox(height: 2),
        Text(
          p.pinBloqueado ? 'Se bloqueó por varios intentos fallidos. Genera otro para poder recibir tu pedido.' : 'Díctaselo $quien. No lo compartas antes.',
          style: Letra.asap(15, alto: 1.35, color: p.pinBloqueado ? Colores.rojo : Colores.gris),
        ),
        const SizedBox(height: 12),
        Semantics(
          label: 'PIN ${p.pin.split('').join(' ')}',
          excludeSemantics: true,
          child: AnimatedContainer(
            duration: Movimiento.de(context, 260),
            curve: Movimiento.curva,
            padding: EdgeInsets.symmetric(vertical: p.tocaPin ? 18 : 10),
            decoration: BoxDecoration(
              color: p.pinBloqueado ? Colores.panel : (p.tocaPin ? Colores.maracuya : Colores.maracuyaSuave),
              borderRadius: Radios.boton,
            ),
            child: Center(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  p.pin.split('').join(' '),
                  textScaler: TextScaler.noScaling,
                  style: Letra.cifra(
                    p.tocaPin ? 68 : 38,
                    color: p.pinBloqueado ? Colores.gris : Colores.tinta,
                  ).copyWith(decoration: p.pinBloqueado ? TextDecoration.lineThrough : null),
                ),
              ),
            ),
          ),
        ),
        if (p.pinBloqueado) ...[
          const SizedBox(height: 12),
          Boton('Generar otro PIN', alTocar: alRenovar, ocupado: ocupado ? 'Un momento...' : null),
        ] else
          Align(
            alignment: Alignment.centerLeft,
            child: Enlace('Generar otro PIN', alTocar: ocupado ? null : alRenovar),
          ),
      ],
    );
  }
}

/// Lo que ha pasado, con su hora, y lo que falta.
class Historia extends StatelessWidget {
  const Historia(this.pedido, {super.key});

  final Pedido pedido;

  @override
  Widget build(BuildContext context) {
    final pasos = pedido.historia;
    return Column(
      children: [
        for (final (i, p) in pasos.indexed)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  width: 22,
                  child: Column(
                    children: [
                      const SizedBox(height: 5),
                      Container(
                        width: 14,
                        height: 14,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: !p.hecho ? Colores.blanco : (pedido.cancelado && i == pasos.length - 1 ? Colores.rojo : Colores.hoja),
                          border: p.hecho ? null : Border.all(width: 2, color: Colores.borde),
                        ),
                      ),
                      if (i < pasos.length - 1)
                        Expanded(
                          child: Container(width: 2, margin: const EdgeInsets.only(top: 5), color: Colores.linea),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 14),
                    child: MergeSemantics(
                      child: Wrap(
                        spacing: 12,
                        alignment: WrapAlignment.spaceBetween,
                        children: [
                          Text(
                            p.titulo,
                            semanticsLabel: p.hecho ? p.titulo : '${p.titulo}, falta',
                            style: Letra.asap(16, peso: p.hecho ? 500 : 400, color: p.hecho ? Colores.tinta : Colores.gris),
                          ),
                          if (p.hecho) Text(p.cuando, style: Letra.asap(15, color: Colores.gris, cifras: true)),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// Llena el carrito con lo mismo de un pedido. Si algo cambió o el carrito tenía cosas, pregunta antes.
class PedirDeNuevo extends StatefulWidget {
  const PedirDeNuevo(this.pedido, {super.key, this.tipo = TipoBoton.borde, this.ancho = true});

  final Pedido pedido;
  final TipoBoton tipo;
  final bool ancho;

  @override
  State<PedirDeNuevo> createState() => _PedirDeNuevoState();
}

class _PedirDeNuevoState extends State<PedirDeNuevo> {
  bool _ocupado = false;

  Future<void> _pedir() async {
    final tienda = Tienda.de(context);
    setState(() => _ocupado = true);
    try {
      final d = await tienda.api.get('/orders/${widget.pedido.id}/repeat');
      if (!mounted) return;
      final platos = [for (final x in (d['items'] as List? ?? const [])) (x as Map).cast<String, dynamic>()];
      final faltan = [for (final x in (d['missing'] as List? ?? const [])) '$x'];
      final cambios = [for (final x in (d['changed'] as List? ?? const [])) '${(x as Map)['name']}: antes ${dinero(x['before'])}, ahora ${dinero(x['now'])}'];
      final motivo = '${d['reason'] ?? ''}';
      if (platos.isEmpty || faltan.isNotEmpty || cambios.isNotEmpty || !tienda.carrito.vacio) {
        final seguir = await abrirHoja<bool>(
          context,
          (context) => Hoja(
            titulo: platos.isEmpty ? 'No se puede repetir' : 'Antes de llenar tu carrito',
            pie: platos.isEmpty
                ? [Boton('Entendido', alTocar: () => Navigator.pop(context, false))]
                : [
                    Boton('No, gracias', tipo: TipoBoton.borde, alTocar: () => Navigator.pop(context, false)),
                    Boton('Llenar el carrito', alTocar: () => Navigator.pop(context, true)),
                  ],
            child: Pila(
              children: [
                if (motivo.isNotEmpty) Text('${motivo.replaceFirst(RegExp(r'\.$'), '')}.', style: Letra.normal),
                if (faltan.isNotEmpty) _Lista('Ya no está disponible', faltan),
                if (cambios.isNotEmpty) _Lista('Cambió de precio', cambios),
                if (platos.isNotEmpty && !tienda.carrito.vacio)
                  Text('Se quitará lo que tienes en el carrito, de ${tienda.carrito.restaurante!.nombre}.', style: Letra.normal),
              ],
            ),
          ),
        );
        if (seguir != true || !mounted) return;
      }
      tienda.carrito.reemplazar(platos);
      unawaited(irA<void>(context, const PantallaCarrito()));
    } on ErrorApi catch (e) {
      avisar(mensajeDe(e, 'No se pudo revisar el pedido. Inténtalo de nuevo'));
    } finally {
      if (mounted) setState(() => _ocupado = false);
    }
  }

  @override
  Widget build(BuildContext context) => Boton(
    'Pedir de nuevo',
    icono: Trazo.repetir,
    tipo: widget.tipo,
    ancho: widget.ancho,
    etiqueta: 'Pedir de nuevo a ${widget.pedido.restauranteNombre}',
    alTocar: _pedir,
    ocupado: _ocupado ? 'Revisando...' : null,
  );
}

class _Lista extends StatelessWidget {
  const _Lista(this.titulo, this.cosas);

  final String titulo;
  final List<String> cosas;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(titulo, style: Letra.fuerte),
      for (final c in cosas) Text(c, style: Letra.asap(16, color: Colores.gris)),
    ],
  );
}

/// Pregunta y cancela. Devuelve si quedó cancelado.
Future<bool> cancelarPedido(BuildContext context, Pedido p) async {
  final tienda = Tienda.de(context);
  final si = await preguntar(
    context,
    '¿Cancelar este pedido?',
    texto: 'No tiene costo mientras el restaurante no lo haya aceptado.',
    confirmar: 'Sí, cancelar',
    cancelar: 'No, seguir',
    peligro: true,
  );
  if (!si) return false;
  try {
    await tienda.api.patch('/orders/${p.id}/cancel');
    avisar('Cancelamos tu pedido', TipoAviso.bien);
    return true;
  } on ErrorApi catch (e) {
    avisar(mensajeDe(e, 'No se pudo cancelar el pedido'));
    return false;
  } finally {
    await tienda.pedidos?.cargar();
  }
}
