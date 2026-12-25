import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/pedido.dart';
import '../datos/tienda.dart';
import 'imagen_privada.dart';

/// Los datos para transferir, listos para copiar, y el comprobante. Son los de FormularioTransferencia.jsx.
class DatosTransferencia extends StatefulWidget {
  const DatosTransferencia(this.pedido, {super.key, required this.alSubir});

  final Pedido pedido;
  final Future<void> Function() alSubir;

  @override
  State<DatosTransferencia> createState() => _DatosTransferenciaState();
}

class _DatosTransferenciaState extends State<DatosTransferencia> {
  bool _subiendo = false;

  Future<void> _subir() async {
    final api = Tienda.de(context).api;
    final archivo = await Archivo.elegir(context, conPdf: true);
    if (archivo == null || !mounted) return;
    setState(() => _subiendo = true);
    try {
      await api.pedir('PUT', '/orders/${widget.pedido.id}/receipt', archivo: archivo.bytes, tipo: archivo.tipo);
      avisar('Recibimos tu comprobante', TipoAviso.bien);
      await widget.alSubir();
    } on ErrorApi catch (e) {
      avisar(mensajeDe(e, 'No se pudo subir el comprobante. Inténtalo de nuevo'));
    } finally {
      if (mounted) setState(() => _subiendo = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.pedido;
    final recibido = p.conComprobante;
    return Caja(
      child: Pila(
        children: [
          if (recibido)
            const Mensaje('Recibimos tu comprobante. Tu pedido empieza en cuanto confirmemos el pago.', tono: Tono.bien)
          else ...[
            Semantics(header: true, child: Text('Haz la transferencia', style: Letra.subtitulo)),
            Column(children: [Fila('Monto', dinero(p.total), fuerte: true), const Fila('Banco', 'Banco Simulado S.A.'), const Fila('Titular', 'Deliveo EC')]),
            const _Copiable('Cuenta', '1234-5678-9012-3456'),
            _Copiable('Referencia', 'ORD-${p.numeroCorto.substring(1)}'),
            Text('Pon la referencia en tu transferencia para que podamos encontrarla. Después sube una captura o el PDF.', style: Letra.gris),
          ],
          Boton(
            recibido ? 'Cambiar el comprobante' : 'Subir el comprobante',
            icono: Trazo.subir,
            grande: !recibido,
            tipo: recibido ? TipoBoton.borde : TipoBoton.principal,
            alTocar: _subir,
            ocupado: _subiendo ? 'Subiendo...' : null,
          ),
        ],
      ),
    );
  }
}

class _Copiable extends StatelessWidget {
  const _Copiable(this.nombre, this.valor);

  final String nombre;
  final String valor;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: () async {
      await Clipboard.setData(ClipboardData(text: valor));
      avisar('$nombre copiada', TipoAviso.bien);
    },
    etiqueta: 'Copiar $nombre: $valor',
    construir: (context, pulsado) => Container(
      constraints: const BoxConstraints(minHeight: 60),
      padding: const EdgeInsets.fromLTRB(14, 8, 14, 8),
      decoration: BoxDecoration(color: pulsado ? Colores.desactivado : Colores.panel, borderRadius: Radios.boton),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(nombre, style: Letra.asap(14, alto: 1.3, color: Colores.gris)),
                Text(valor, style: Letra.asap(18, peso: 700, alto: 1.25, cifras: true)),
              ],
            ),
          ),
          const Icono(Trazo.copiar, color: Colores.mora, tamano: 22),
        ],
      ),
    ),
  );
}
