import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'estilo.dart';
import 'icono.dart';
import 'piezas.dart';
import 'trazos.dart';

/// Un campo con su etiqueta encima y su error debajo. Con "clave", un botón para ver lo escrito.
class Campo extends StatefulWidget {
  const Campo(
    this.etiqueta, {
    super.key,
    required this.control,
    this.opcional = false,
    this.clave = false,
    this.error,
    this.pista,
    this.ejemplo,
    this.teclado,
    this.sugerencias,
    this.siguiente = true,
    this.alEnviar,
    this.alCambiar,
    this.formatos,
    this.maximo,
    this.lineas = 1,
    this.mayusculas = TextCapitalization.none,
    this.foco,
    this.activo = true,
    this.derecha,
  });

  final String etiqueta;
  final TextEditingController control;
  final bool opcional;
  final bool clave;
  final String? error;
  final String? pista;
  final String? ejemplo;
  final TextInputType? teclado;
  final List<String>? sugerencias;

  /// Si el teclado ofrece "Siguiente" en vez de "Listo".
  final bool siguiente;
  final VoidCallback? alEnviar;
  final ValueChanged<String>? alCambiar;
  final List<TextInputFormatter>? formatos;
  final int? maximo;
  final int lineas;
  final TextCapitalization mayusculas;
  final FocusNode? foco;
  final bool activo;
  final Widget? derecha;

  @override
  State<Campo> createState() => _CampoState();
}

class _CampoState extends State<Campo> {
  late final _foco = widget.foco ?? FocusNode();
  bool _visible = false;

  /// Se está corrigiendo: el error se esconde hasta que la pantalla lo vuelva a revisar.
  bool _corrigiendo = false;

  @override
  void didUpdateWidget(Campo antes) {
    super.didUpdateWidget(antes);
    _corrigiendo = false;
  }

  @override
  void initState() {
    super.initState();
    _foco.addListener(_repintar);
  }

  void _repintar() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _foco.removeListener(_repintar);
    if (widget.foco == null) _foco.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = widget;
    final mal = c.error != null && !_corrigiendo;
    final enfocado = _foco.hasFocus;
    return Padding(
      padding: const EdgeInsets.only(bottom: 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ExcludeSemantics(
            child: Text.rich(
              TextSpan(
                text: c.etiqueta,
                children: [
                  if (c.opcional)
                    TextSpan(
                      text: ' (opcional)',
                      style: Letra.asap(13, color: Colores.gris),
                    ),
                ],
              ),
              style: Letra.asap(15, peso: 600),
            ),
          ),
          const SizedBox(height: 6),
          AnimatedContainer(
            duration: Movimiento.de(context, 120),
            decoration: BoxDecoration(
              color: c.activo ? Colores.blanco : Colores.panel,
              borderRadius: Radios.campo,
              border: Border.all(width: 1.5, color: mal ? Colores.rojo : (enfocado ? Colores.mora : Colores.lineaCampo)),
              boxShadow: enfocado ? const [BoxShadow(color: Colores.foco, spreadRadius: 3)] : null,
            ),
            child: Row(
              children: [
                Expanded(
                  child: Semantics(
                    label: '${c.etiqueta}${c.opcional ? ', opcional' : ''}${mal ? '. ${c.error}' : ''}',
                    child: TextField(
                      controller: c.control,
                      focusNode: _foco,
                      enabled: c.activo,
                      obscureText: c.clave && !_visible,
                      enableSuggestions: !c.clave,
                      autocorrect: c.lineas > 1, // solo donde se escriben frases
                      keyboardType: c.teclado ?? (c.lineas > 1 ? TextInputType.multiline : null),
                      textInputAction: c.lineas > 1 ? null : (c.siguiente ? TextInputAction.next : TextInputAction.done),
                      autofillHints: c.sugerencias,
                      onSubmitted: c.alEnviar == null ? null : (_) => c.alEnviar!(),
                      onChanged: (texto) {
                        if (mal) setState(() => _corrigiendo = true);
                        c.alCambiar?.call(texto);
                      },
                      inputFormatters: c.formatos,
                      maxLength: c.maximo,
                      minLines: c.lineas > 1 ? c.lineas : null,
                      maxLines: c.lineas > 1 ? 6 : 1,
                      textCapitalization: c.mayusculas,
                      scrollPadding: const EdgeInsets.fromLTRB(20, 20, 20, 120),
                      style: Letra.normal.copyWith(fontSize: 17),
                      cursorWidth: 2,
                      decoration: InputDecoration(
                        isDense: true,
                        border: InputBorder.none,
                        counterText: '',
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                        hintText: c.ejemplo,
                        hintStyle: Letra.asap(17, color: const Color(0xFF7C6B73)),
                      ),
                    ),
                  ),
                ),
                if (c.clave)
                  BotonIcono(
                    _visible ? Trazo.oculto : Trazo.ojo,
                    nombre: _visible ? 'Ocultar la contraseña' : 'Ver la contraseña',
                    color: Colores.gris,
                    alTocar: () => setState(() => _visible = !_visible),
                  ),
                ?c.derecha,
              ],
            ),
          ),
          if (mal)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: ExcludeSemantics(
                child: Text(c.error!, style: Letra.asap(15, peso: 600, color: Colores.rojo)),
              ),
            )
          else if (c.pista != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(c.pista!, style: Letra.gris),
            ),
        ],
      ),
    );
  }
}

/// Un código de números que llega por correo o de una app: grande y separado, para copiarlo sin perderse.
class CampoCodigo extends StatelessWidget {
  const CampoCodigo(this.etiqueta, {super.key, required this.control, this.alCambiar, this.alEnviar, this.pista, this.enfocar = false});

  final String etiqueta;
  final TextEditingController control;
  final ValueChanged<String>? alCambiar;
  final VoidCallback? alEnviar;
  final String? pista;
  final bool enfocar;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ExcludeSemantics(child: Text(etiqueta, style: Letra.asap(15, peso: 600))),
        const SizedBox(height: 6),
        Semantics(
          label: etiqueta,
          child: TextField(
            controller: control,
            autofocus: enfocar,
            keyboardType: TextInputType.number,
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.oneTimeCode],
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
            onChanged: alCambiar,
            onSubmitted: alEnviar == null ? null : (_) => alEnviar!(),
            textAlign: TextAlign.center,
            scrollPadding: const EdgeInsets.fromLTRB(20, 20, 20, 140),
            style: Letra.cifra(34).copyWith(letterSpacing: 8),
            decoration: InputDecoration(
              filled: true,
              fillColor: Colores.blanco,
              hintText: '000000',
              hintStyle: Letra.cifra(34, color: Colores.borde).copyWith(letterSpacing: 8),
              contentPadding: const EdgeInsets.symmetric(vertical: 14),
              enabledBorder: const OutlineInputBorder(
                borderRadius: Radios.campo,
                borderSide: BorderSide(width: 1.5, color: Colores.lineaCampo),
              ),
              focusedBorder: const OutlineInputBorder(
                borderRadius: Radios.campo,
                borderSide: BorderSide(width: 2, color: Colores.mora),
              ),
            ),
          ),
        ),
        if (pista != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(pista!, style: Letra.gris),
          ),
      ],
    ),
  );
}

/// Una opción de varias: se elige una.
class Opcion extends StatelessWidget {
  const Opcion({super.key, required this.icono, required this.nombre, this.detalle, required this.elegida, required this.alElegir});

  final Trazo icono;
  final String nombre;
  final String? detalle;
  final bool elegida;
  final VoidCallback? alElegir;

  @override
  Widget build(BuildContext context) {
    final apagada = alElegir == null && !elegida;
    return Pulsable(
      alTocar: alElegir,
      elegido: elegida,
      construir: (context, pulsado) => AnimatedContainer(
        duration: Movimiento.de(context, 120),
        constraints: const BoxConstraints(minHeight: 60),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: elegida ? Colores.moraSuave : (apagada || pulsado ? Colores.panel : Colores.blanco),
          borderRadius: Radios.boton,
          border: Border.all(width: elegida ? 2 : 1.5, color: elegida ? Colores.mora : Colores.borde),
        ),
        child: Row(
          children: [
            Icono(icono, color: apagada ? Colores.gris : Colores.mora, tamano: 24),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(nombre, style: Letra.asap(16, peso: 600, color: apagada ? Colores.gris : Colores.tinta)),
                  if (detalle != null) Text(detalle!, style: Letra.asap(14, color: Colores.gris)),
                ],
              ),
            ),
            if (elegida) const Icono(Trazo.listo, color: Colores.mora),
          ],
        ),
      ),
    );
  }
}

/// Sí o no, con su texto al lado.
class Casilla extends StatelessWidget {
  const Casilla(this.texto, {super.key, required this.marcada, required this.alCambiar});

  final String texto;
  final bool marcada;
  final ValueChanged<bool> alCambiar;

  @override
  Widget build(BuildContext context) => Semantics(
    checked: marcada,
    label: texto,
    onTap: () => alCambiar(!marcada),
    excludeSemantics: true,
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => alCambiar(!marcada),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            AnimatedContainer(
              duration: Movimiento.de(context, 120),
              width: 24,
              height: 24,
              decoration: BoxDecoration(
                color: marcada ? Colores.mora : Colores.blanco,
                borderRadius: Radios.campo,
                border: Border.all(width: 1.5, color: marcada ? Colores.mora : Colores.lineaCampo),
              ),
              child: marcada ? const Center(child: Icono(Trazo.listo, color: Colores.blanco, tamano: 18, grosor: 2.5)) : null,
            ),
            const SizedBox(width: 12),
            Expanded(child: Text(texto, style: Letra.normal)),
          ],
        ),
      ),
    ),
  );
}

/// Una opción corta entre varias, en línea con las demás.
class Ficha extends StatelessWidget {
  const Ficha(this.texto, {super.key, required this.elegida, required this.alTocar, this.icono});

  final String texto;
  final bool elegida;
  final VoidCallback? alTocar;
  final Trazo? icono;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    elegido: elegida,
    construir: (context, pulsado) => AnimatedContainer(
      duration: Movimiento.de(context, 120),
      constraints: const BoxConstraints(minHeight: 48, minWidth: 56),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: elegida ? Colores.mora : (pulsado ? Colores.panel : Colores.blanco),
        borderRadius: Radios.campo,
        border: Border.all(width: 1.5, color: elegida ? Colores.mora : Colores.borde),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (icono != null) ...[Icono(icono!, tamano: 20, color: elegida ? Colores.blanco : Colores.mora), const SizedBox(width: 8)],
          Flexible(
            child: Text(
              texto,
              style: Letra.asap(16, peso: 600, alto: 1.2, color: elegida ? Colores.blanco : (alTocar == null ? Colores.gris : Colores.tinta), cifras: true),
            ),
          ),
        ],
      ),
    ),
  );
}
