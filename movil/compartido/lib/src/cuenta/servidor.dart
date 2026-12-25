import 'dart:async';

import 'package:flutter/material.dart';

import '../datos/direcciones.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/campo.dart';
import '../diseno/estilo.dart';
import '../diseno/hoja.dart';
import '../diseno/piezas.dart';

/// Para cambiar la computadora con la que habla la app. Solo se ve en la versión para el wifi de casa.
class EnlaceServidor extends StatefulWidget {
  const EnlaceServidor({super.key});

  @override
  State<EnlaceServidor> createState() => _EnlaceServidorState();
}

class _EnlaceServidorState extends State<EnlaceServidor> {
  @override
  Widget build(BuildContext context) => Direcciones.servidor == null
      ? const SizedBox.shrink()
      : Enlace(
          'Servidor: ${Direcciones.servidor}',
          alTocar: () async {
            await cambiarServidor(context);
            if (mounted) setState(() {});
          },
        );
}

Future<void> cambiarServidor(BuildContext context) => abrirHoja<void>(context, (_) => const _HojaServidor());

class _HojaServidor extends StatefulWidget {
  const _HojaServidor();

  @override
  State<_HojaServidor> createState() => _HojaServidorState();
}

class _HojaServidorState extends State<_HojaServidor> {
  final _direccion = TextEditingController(text: Direcciones.servidor);
  String? _error;
  bool _buscando = false;

  @override
  void dispose() {
    _direccion.dispose();
    super.dispose();
  }

  Future<void> _guardar() async {
    if (_buscando) return;
    final servidor = Direcciones.limpiar(_direccion.text);
    if (servidor == null) return setState(() => _error = 'Escribe la dirección que sale en la ventana, como 192.168.1.5');
    setState(() {
      _buscando = true;
      _error = null;
    });
    final servicios = Servicios.de(context);
    // Se guarda solo si contesta: así no se cambia una buena por una mal escrita
    if (!await servicios.api.responde(Direcciones.apiDe(servidor))) {
      if (!mounted) return;
      return setState(() {
        _buscando = false;
        _error = 'Deliveo no responde en $servidor. Revisa que esté encendido en la computadora y que el celular use el mismo wifi.';
      });
    }
    await Direcciones.cambiar(servicios.api.almacen, servidor);
    servicios.api.base = Direcciones.api;
    servicios.enVivo.reintentar();
    avisar('Conectado a $servidor', TipoAviso.bien);
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: 'Dirección del servidor',
    ocupada: _buscando,
    pie: [Boton('Conectar', alTocar: _guardar, ocupado: _buscando ? 'Buscando...' : null)],
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Es la que muestra la computadora al abrir iniciar-deliveo.bat.', style: Letra.normal),
        const SizedBox(height: 16),
        Campo(
          'Dirección',
          control: _direccion,
          error: _error,
          ejemplo: '192.168.1.5',
          teclado: TextInputType.url,
          siguiente: false,
          alEnviar: () => unawaited(_guardar()),
        ),
      ],
    ),
  );
}
