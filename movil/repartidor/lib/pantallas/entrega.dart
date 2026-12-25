import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../datos/entrega.dart';
import '../datos/reparto.dart';
import 'pin.dart';

/// Una entrega, un destino y una acción. Recoger y entregar tienen los mismos botones en el mismo sitio.
class VistaEntrega extends StatefulWidget {
  const VistaEntrega(this.reparto, this.entrega, {super.key, required this.alEntregar, this.sobreBarra = false});

  final Reparto reparto;
  final Entrega entrega;
  final Future<void> Function(Entrega entrega) alEntregar;
  final bool sobreBarra;

  @override
  State<VistaEntrega> createState() => _VistaEntregaState();
}

class _VistaEntregaState extends State<VistaEntrega> {
  bool _comprobando = false;

  Entrega get e => widget.entrega;

  Future<void> _abrir(Uri direccion, String siFalla) async {
    try {
      if (await launchUrl(direccion, mode: LaunchMode.externalApplication)) return;
    } catch (error) {
      debugPrint('No se pudo abrir ${direccion.scheme}: ${error.runtimeType}');
    }
    avisar(siFalla);
  }

  Future<bool> _recoger() async {
    try {
      await widget.reparto.recoger(e);
      avisar('En camino. El cliente ya lo sabe.', TipoAviso.bien);
      return true;
    } on Duda {
      return false; // se explica en la pantalla
    } on ErrorApi catch (error) {
      avisar(mensajeDe(error, 'No se pudo actualizar la entrega'));
      return false;
    }
  }

  // Al entregarse, el pedido sale de la lista y esta vista desaparece: lo que sigue se guarda antes
  Future<bool> _dejar() async {
    final (entrega, alEntregar) = (e, widget.alEntregar);
    try {
      await widget.reparto.entregar(entrega);
      HapticFeedback.mediumImpact();
      await alEntregar(entrega);
      return true;
    } on Duda {
      return false;
    } on ErrorApi catch (error) {
      avisar(mensajeDe(error, 'No se pudo confirmar la entrega'));
      return false;
    }
  }

  Future<void> _pedirPin() async {
    final (entrega, alEntregar) = (e, widget.alEntregar);
    if (await abrirHoja<bool>(context, (_) => HojaPin(widget.reparto, entrega)) ?? false) {
      HapticFeedback.mediumImpact();
      await alEntregar(entrega);
    }
  }

  Future<void> _comprobar() async {
    setState(() => _comprobando = true);
    final bloqueado = e.pinBloqueado;
    await widget.reparto.entregas.cargar();
    if (!mounted) return;
    setState(() => _comprobando = false);
    if (widget.reparto.entregas.sinConexion) {
      avisar('Sigue sin conexión');
    } else if (bloqueado && e.pinBloqueado) {
      avisar('El cliente todavía no genera otro PIN', TipoAviso.info);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.reparto,
    builder: (context, _) {
      final duda = widget.reparto.dudaDe(e.id);
      return Column(
        children: [
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(margen, 16, margen, 24),
              children: [
                if (duda)
                  const Padding(
                    padding: EdgeInsets.only(bottom: 14),
                    child: Mensaje(
                      'Se cortó la conexión y no sabemos si el cambio quedó hecho. Lo comprobamos en cuanto vuelva. No lo repitas.',
                      tono: Tono.pide,
                      icono: Trazo.alerta,
                    ),
                  )
                else if (e.enCamino && e.pinBloqueado)
                  const Padding(
                    padding: EdgeInsets.only(bottom: 14),
                    child: Mensaje(
                      'El PIN se bloqueó por varios intentos. Pide al cliente que genere otro desde su pedido: aquí se desbloquea solo.',
                      tono: Tono.pide,
                      icono: Trazo.candado,
                    ),
                  ),
                CorrePorElRiel(estado: e.enCamino, child: e.enCamino ? _EnCamino(e) : _PorRecoger(e)),
              ],
            ),
          ),
          PieFijo(
            sobreBarra: widget.sobreBarra,
            child: Pila(
              hueco: 10,
              children: [
                // Con la letra al máximo siguen lado a lado: así queda sitio para la dirección
                MediaQuery.withClampedTextScaling(
                  maxScaleFactor: 1.25,
                  child: BotonesEnFila([
                    Boton(
                      'Mapa',
                      icono: Trazo.ubicacion,
                      tipo: TipoBoton.borde,
                      grande: true,
                      etiqueta: e.enCamino ? 'Ver la dirección del cliente en el mapa' : 'Ver el local en el mapa',
                      alTocar: () => _abrir(e.enCamino ? e.mapaDelDestino : e.mapaDelLocal, 'No se pudo abrir el mapa'),
                    ),
                    if (e.enCamino && e.telefono != null)
                      Boton(
                        'Llamar',
                        icono: Trazo.telefono,
                        tipo: TipoBoton.borde,
                        grande: true,
                        etiqueta: 'Llamar a ${e.cliente ?? 'el cliente'}',
                        alTocar: () => _abrir(Uri(scheme: 'tel', path: e.telefono), 'No se pudo abrir el teléfono. Marca ${e.telefono}'),
                      ),
                  ]),
                ),
                _accion(duda),
              ],
            ),
          ),
        ],
      );
    },
  );

  Widget _accion(bool duda) {
    if (duda) return Boton('Comprobar ahora', grande: true, icono: Trazo.refrescar, alTocar: _comprobar, ocupado: _comprobando ? 'Comprobando...' : null);
    if (!e.enCamino) return Deslizar('Desliza: ya lo tengo', accion: 'Ya tengo el pedido', alCompletar: _recoger, ocupado: 'Un momento...', icono: Trazo.bolsa);
    if (!e.conPin) {
      return Deslizar(
        e.forma == Forma.puerta ? 'Desliza: ya lo dejé en la puerta' : 'Desliza: ya lo entregué',
        accion: e.forma == Forma.puerta ? 'Ya lo dejé en la puerta' : 'Ya lo entregué',
        alCompletar: _dejar,
        ocupado: 'Confirmando...',
        icono: Trazo.puerta,
      );
    }
    if (e.pinBloqueado) {
      return Boton('Ya generó otro PIN', grande: true, icono: Trazo.refrescar, alTocar: _comprobar, ocupado: _comprobando ? 'Comprobando...' : null);
    }
    return Boton('Entregar con PIN', grande: true, alTocar: _pedirPin);
  }
}

/// En el local: a dónde ir y el número que se dice en el mostrador.
class _PorRecoger extends StatelessWidget {
  const _PorRecoger(this.e);

  final Entrega e;

  @override
  Widget build(BuildContext context) => Comanda(
    filo: FiloComanda.lista,
    talon: Pila(
      hueco: 10,
      children: [
        Text('Después, llévalo a', style: Letra.asap(14, alto: 1.3, color: Colores.gris)),
        Text(e.destino, style: Letra.asap(17, peso: 600, alto: 1.3)),
        if (e.cobrar != null) Nota(e.pago, icono: Trazo.efectivo),
        if (e.programado != null) Nota('Programado para ${diaYHora(e.programado)}', icono: Trazo.calendario),
        if (e.instrucciones != null) Nota(e.instrucciones!),
        if (e.cobrar == null) Dato(Trazo.tarjeta, e.pago),
        if (e.forma != null) Dato(e.forma!.icono, '${e.forma!.nombre}${e.conPin ? ', con PIN' : ''}'),
      ],
    ),
    child: Pila(
      hueco: 10,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 6,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const Insignia('Por recoger', tono: Tono.bien),
            if (e.gana != null) _Gana(e.gana!),
          ],
        ),
        Text(e.local, style: Letra.asap(24, peso: 700, alto: 1.2)),
        if (e.direccionLocal != null) Text(e.direccionLocal!, style: Letra.asap(19, peso: 500, alto: 1.3)),
        const SizedBox(height: 2),
        Text('Pide este número en el mostrador', style: Letra.asap(14, alto: 1.3, color: Colores.gris)),
        FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: NumeroPedido(e.numeroCorto, tamano: 52)),
      ],
    ),
  );
}

/// En la calle: a dónde, qué dijo el cliente y cuánto cobrar.
class _EnCamino extends StatelessWidget {
  const _EnCamino(this.e);

  final Entrega e;

  @override
  Widget build(BuildContext context) => Comanda(
    filo: FiloComanda.activa,
    talon: _Cobro(e),
    child: Pila(
      hueco: 10,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 6,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const Insignia('En camino', tono: Tono.mora),
            if (e.gana != null) _Gana(e.gana!),
          ],
        ),
        Text(e.destino, style: Letra.asap(26, peso: 700, alto: 1.2)),
        if (e.referencia != null) Text(e.referencia!, style: Letra.asap(19, peso: 500, alto: 1.3)),
        if (e.instrucciones != null) Nota(e.instrucciones!, grande: true),
        if (e.programado != null) Nota('Programado para ${diaYHora(e.programado)}', icono: Trazo.calendario),
        const SizedBox(height: 2),
        if (e.forma != null) Dato(e.forma!.icono, e.forma!.indicacion),
        Dato(Trazo.persona, '${e.cliente ?? 'Cliente'}${e.telefono == null ? ', sin teléfono' : ''}'),
        Dato(Trazo.tienda, '${e.local}, ${e.numeroCorto}'),
      ],
    ),
  );
}

class _Gana extends StatelessWidget {
  const _Gana(this.gana);

  final double gana;

  @override
  Widget build(BuildContext context) => Text.rich(
    TextSpan(
      text: 'Ganas ',
      style: Letra.asap(15, color: Colores.gris),
      children: [
        TextSpan(
          text: dinero(gana),
          style: Letra.cifra(20, color: Colores.hojaFuerte),
        ),
      ],
    ),
  );
}

/// El efectivo se ve a dos metros. Lo ya pagado también se dice: evita cobrar dos veces.
class _Cobro extends StatelessWidget {
  const _Cobro(this.e);

  final Entrega e;

  @override
  Widget build(BuildContext context) => e.cobrar == null
      ? Dato(Trazo.listo, '${e.pago}. No cobres nada.', color: Colores.hojaFuerte)
      : Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: const BoxDecoration(color: Colores.maracuya, borderRadius: Radios.boton),
          child: Row(
            children: [
              const Icono(Trazo.efectivo, tamano: 32),
              const SizedBox(width: 12),
              Expanded(child: Text('Cobrar en efectivo', style: Letra.asap(18, peso: 600, alto: 1.2))),
              const SizedBox(width: 8),
              Text(dinero(e.cobrar), style: Letra.cifra(36)),
            ],
          ),
        );
}
