import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:file_selector/file_selector.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

/// Una foto que solo ve su dueño: se baja al tocar y no se guarda en el celular.
class ImagenPrivada extends StatefulWidget {
  const ImagenPrivada({super.key, required this.texto, required this.titulo, required this.leer});

  final String texto;
  final String titulo;
  final Future<Uint8List> Function() leer;

  @override
  State<ImagenPrivada> createState() => _ImagenPrivadaState();
}

class _ImagenPrivadaState extends State<ImagenPrivada> {
  bool _bajando = false;

  Future<void> _ver() async {
    setState(() => _bajando = true);
    try {
      final bytes = await widget.leer();
      if (!mounted) return;
      if (Archivo.tipoDe(bytes) == 'application/pdf') return avisar('Es un PDF y ya lo recibimos. Para verlo, abre este pedido en la web.', TipoAviso.info);
      unawaited(
        abrirHoja<void>(
          context,
          (_) => Hoja(
            titulo: widget.titulo,
            child: ClipRRect(
              borderRadius: Radios.boton,
              child: InteractiveViewer(maxScale: 5, child: Image.memory(bytes, semanticLabel: widget.titulo)),
            ),
          ),
        ),
      );
    } on ErrorApi catch (e) {
      avisar(mensajeDe(e, 'No se pudo abrir la foto'));
    } finally {
      if (mounted) setState(() => _bajando = false);
    }
  }

  @override
  Widget build(BuildContext context) =>
      Boton(widget.texto, icono: Trazo.adjunto, tipo: TipoBoton.borde, alTocar: _ver, ocupado: _bajando ? 'Abriendo...' : null);
}

/// Una foto o un PDF elegido en el celular, ya revisado.
class Archivo {
  const Archivo(this.bytes, this.tipo);

  final Uint8List bytes;
  final String tipo;

  static const maximo = 5 * 1024 * 1024;

  /// Lo que es de verdad, por sus primeros bytes: la extensión puede mentir.
  static String? tipoDe(Uint8List b) {
    bool empieza(List<int> firma) => b.length > firma.length && [for (final (i, x) in firma.indexed) b[i] == x].every((bien) => bien);
    if (empieza(const [0xFF, 0xD8, 0xFF])) return 'image/jpeg';
    if (empieza(const [0x89, 0x50, 0x4E, 0x47])) return 'image/png';
    return empieza(const [0x25, 0x50, 0x44, 0x46]) ? 'application/pdf' : null;
  }

  /// Por qué no sirve, o nulo.
  static String? motivoDe(Uint8List b, {required bool conPdf}) {
    final tipo = tipoDe(b);
    if (tipo == null || (tipo == 'application/pdf' && !conPdf)) {
      return conPdf ? 'Tiene que ser una foto JPG o PNG, o un PDF' : 'La foto tiene que ser JPG o PNG';
    }
    return b.length > maximo ? 'No puede pesar más de 5 MB' : null;
  }

  /// Pregunta de dónde sacarlo. Nulo si la persona se arrepiente.
  static Future<Archivo?> elegir(BuildContext context, {bool conPdf = false}) async {
    final de = await abrirHoja<String>(
      context,
      (context) => Hoja(
        titulo: conPdf ? '¿De dónde lo sacamos?' : '¿Qué foto usamos?',
        relleno: const EdgeInsets.only(top: 8, bottom: 12),
        child: Renglones([
          Renglon(icono: Trazo.adjunto, nombre: 'Elegir una foto', alTocar: () => Navigator.pop(context, 'galeria')),
          Renglon(icono: Trazo.camara, nombre: 'Tomar una foto', alTocar: () => Navigator.pop(context, 'camara')),
          if (conPdf) Renglon(icono: Trazo.nota, nombre: 'Elegir un PDF', alTocar: () => Navigator.pop(context, 'pdf')),
        ]),
      ),
    );
    if (de == null) return null;
    try {
      final elegido = de == 'pdf'
          ? await openFile(
              acceptedTypeGroups: const [
                XTypeGroup(label: 'PDF', mimeTypes: ['application/pdf']),
              ],
            )
          // Reducida, una foto de la cámara cabe siempre en los 5 MB
          : await ImagePicker().pickImage(
              source: de == 'camara' ? ImageSource.camera : ImageSource.gallery,
              maxWidth: 2000,
              maxHeight: 2000,
              imageQuality: 85,
              requestFullMetadata: false,
            );
      if (elegido == null) return null;
      final bytes = await elegido.readAsBytes();
      final motivo = motivoDe(bytes, conPdf: conPdf);
      if (motivo == null) return Archivo(bytes, tipoDe(bytes)!);
      avisar(motivo);
    } on PlatformException catch (e) {
      debugPrint('No se pudo elegir: ${e.code}');
      avisar(de == 'camara' ? 'No se pudo abrir la cámara' : 'No se pudo abrir ese archivo');
    }
    return null;
  }
}
