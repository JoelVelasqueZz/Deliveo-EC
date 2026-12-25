import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../datos/api.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/campo.dart';
import '../diseno/comanda.dart';
import '../diseno/estilo.dart';
import '../diseno/hoja.dart';
import '../diseno/marco.dart';
import '../diseno/piezas.dart';
import '../diseno/trazos.dart';
import 'app.dart';

class PantallaAjustesDosPasos extends StatefulWidget {
  const PantallaAjustesDosPasos({super.key});

  @override
  State<PantallaAjustesDosPasos> createState() => _PantallaAjustesDosPasosState();
}

class _PantallaAjustesDosPasosState extends State<PantallaAjustesDosPasos> {
  Datos? _estado;
  Object? _error;
  bool _guardando = false;

  Api get _api => Servicios.de(context).api;
  bool get _activo => _estado?['enabled'] == true;
  String get _metodo => '${_estado?['method'] ?? 'email'}';

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  Future<void> _cargar() async {
    setState(() => _error = null);
    try {
      final datos = await _api.get('/auth/2fa/status');
      if (mounted) setState(() => _estado = datos);
    } on ErrorApi catch (error) {
      if (mounted) setState(() => _error = error);
    }
  }

  /// Si ya hay dos pasos, primero se confirma la identidad: el servidor da un permiso que sirve una vez.
  Future<void> _elegir(String? metodo) async {
    if (_guardando) return;
    String? permiso;
    if (_activo) {
      permiso = await abrirHoja<String>(
        context,
        (_) => _HojaIdentidad(conCodigo: _estado?['codigoDisponible'] == true, conClave: _estado?['tieneContrasena'] != false),
      );
      if (permiso == null || !mounted) return;
    }
    setState(() => _guardando = true);
    try {
      if (metodo == 'totp') {
        final datos = await _api.post('/auth/totp/setup');
        if (!mounted) return;
        if (await irA<bool>(context, _PantallaVincular(clave: '${datos['secret']}', permiso: permiso)) ?? false) {
          avisar('Tu app de autenticación quedó vinculada', TipoAviso.bien);
        }
      } else {
        await _api.post('/auth/2fa/toggle', {'enabled': metodo != null, 'method': 'email', 'permiso': ?permiso});
        avisar(metodo == null ? 'Verificación en dos pasos desactivada' : 'Te pediremos un código por correo al entrar', TipoAviso.bien);
      }
      if (mounted) await _cargar();
    } on ErrorApi catch (error) {
      avisar(mensajeDe(error, 'No se pudo cambiar la verificación en dos pasos'));
    } finally {
      if (mounted) setState(() => _guardando = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Column(
      children: [
        const BarraArriba(titulo: 'Verificación en dos pasos', volver: true),
        Expanded(
          child: _estado == null
              ? (_error == null
                    ? const Cargando('Cargando...')
                    : Vacio(
                        icono: Trazo.alerta,
                        titulo: 'No se pudo cargar',
                        texto: mensajeDe(_error!, 'Inténtalo de nuevo en un momento.'),
                        salida: Boton('Intentar de nuevo', ancho: false, alTocar: _cargar),
                      ))
              : ListView(
                  padding: const EdgeInsets.all(margen),
                  children: [
                    Text('Además de tu contraseña, te pedimos un código al entrar.', style: Letra.asap(16, color: Colores.gris)),
                    const SizedBox(height: 16),
                    Pila(
                      hueco: 10,
                      children: [
                        Opcion(
                          icono: Trazo.puerta,
                          nombre: 'Desactivada',
                          detalle: 'Solo tu contraseña',
                          elegida: !_activo,
                          alElegir: _guardando || !_activo ? null : () => _elegir(null),
                        ),
                        Opcion(
                          icono: Trazo.correo,
                          nombre: 'Código por correo',
                          detalle: 'Lo enviamos a ${_api.usuario?.correo} y dura 10 minutos',
                          elegida: _activo && _metodo == 'email',
                          alElegir: _guardando || (_activo && _metodo == 'email') ? null : () => _elegir('email'),
                        ),
                        Opcion(
                          icono: Trazo.celular,
                          nombre: 'App de autenticación',
                          detalle: 'Google o Microsoft Authenticator. Funciona sin internet y es la más segura',
                          elegida: _activo && _metodo == 'totp',
                          alElegir: _guardando || (_activo && _metodo == 'totp') ? null : () => _elegir('totp'),
                        ),
                      ],
                    ),
                    if (_guardando)
                      const Padding(
                        padding: EdgeInsets.only(top: 24),
                        child: Center(child: Giro()),
                      ),
                  ],
                ),
        ),
      ],
    ),
  );
}

/// Pide la contraseña antes de quitar o cambiar los dos pasos, o un código si la cuenta entra con Google.
class _HojaIdentidad extends StatefulWidget {
  const _HojaIdentidad({required this.conCodigo, required this.conClave});

  final bool conCodigo;
  final bool conClave;

  @override
  State<_HojaIdentidad> createState() => _HojaIdentidadState();
}

class _HojaIdentidadState extends State<_HojaIdentidad> {
  final _clave = TextEditingController();
  final _codigo = TextEditingController();
  Datos? _desafio;
  String? _error;
  bool _ocupada = false;

  @override
  void dispose() {
    _clave.dispose();
    _codigo.dispose();
    super.dispose();
  }

  Future<void> _hacer(Future<void> Function(Api api) accion) async {
    setState(() {
      _ocupada = true;
      _error = null;
    });
    try {
      await accion(Servicios.de(context).api);
    } on ErrorApi catch (error) {
      if (mounted) setState(() => _error = mensajeDe(error, 'No se pudo confirmar tu identidad'));
    } finally {
      if (mounted) setState(() => _ocupada = false);
    }
  }

  void _pedirCodigo() => unawaited(
    _hacer((api) async {
      final d = await api.post('/auth/2fa/confirm/code');
      _codigo.clear();
      if (mounted) setState(() => _desafio = d);
    }),
  );

  void _confirmar() => unawaited(
    _hacer((api) async {
      final d = await api.post(
        '/auth/2fa/confirm',
        _desafio == null ? {'password': _clave.text} : {'challengeId': _desafio!['challengeId'], 'code': _codigo.text},
      );
      if (mounted) {
        setState(() => _ocupada = false);
        Navigator.pop(context, '${d['permiso']}');
      }
    }),
  );

  @override
  Widget build(BuildContext context) {
    final desafio = _desafio;
    final listo = desafio == null ? _clave.text.isNotEmpty : _codigo.text.length == 6;
    return Hoja(
      titulo: 'Confirma que eres tú',
      ocupada: _ocupada,
      pie: [
        if (widget.conCodigo)
          Boton(
            desafio != null ? 'Pedir otro código' : (widget.conClave ? 'Usar un código' : 'Pedir código'),
            tipo: widget.conClave || desafio != null ? TipoBoton.borde : TipoBoton.principal,
            alTocar: _ocupada ? null : _pedirCodigo,
          ),
        if (widget.conClave || desafio != null) Boton('Confirmar', alTocar: listo ? _confirmar : null, ocupado: _ocupada ? 'Comprobando...' : null),
      ],
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 16), child: Mensaje(_error!)),
          if (desafio != null)
            CampoCodigo(
              desafio['method'] == 'totp' ? 'Código de 6 dígitos de tu app de autenticación' : 'Código de 6 dígitos que enviamos a tu correo',
              control: _codigo,
              enfocar: true,
              alCambiar: (_) => setState(() {}),
              alEnviar: listo ? _confirmar : null,
            )
          else if (!widget.conClave)
            Text('Entras con Google y no tienes contraseña. Pide un código para cambiar la verificación en dos pasos.', style: Letra.normal)
          else
            Campo(
              'Escribe tu contraseña para hacer el cambio',
              control: _clave,
              clave: true,
              siguiente: false,
              sugerencias: const [AutofillHints.password],
              alCambiar: (_) => setState(() {}),
              alEnviar: listo ? _confirmar : null,
            ),
        ],
      ),
    );
  }
}

/// En la web se escanea un código QR. Un celular no puede escanear su propia pantalla: aquí se abre la app o se copia la clave.
class _PantallaVincular extends StatefulWidget {
  const _PantallaVincular({required this.clave, this.permiso});

  final String clave;
  final String? permiso;

  @override
  State<_PantallaVincular> createState() => _PantallaVincularState();
}

class _PantallaVincularState extends State<_PantallaVincular> {
  final _codigo = TextEditingController();
  String? _error;
  bool _guardando = false;

  @override
  void dispose() {
    _codigo.dispose();
    super.dispose();
  }

  Future<void> _abrirApp() async {
    final correo = Servicios.de(context).api.usuario?.correo;
    // Los mismos datos que lleva el código QR del servidor
    final direccion = Uri(scheme: 'otpauth', host: 'totp', path: 'Deliveo EC ($correo)', queryParameters: {'secret': widget.clave, 'issuer': 'Deliveo EC'});
    try {
      if (await launchUrl(direccion, mode: LaunchMode.externalApplication)) return;
    } catch (error) {
      debugPrint('Sin app de autenticación: ${error.runtimeType}');
    }
    avisar('No encontramos una app de autenticación. Instala una o copia la clave.', TipoAviso.info);
  }

  Future<void> _copiar() async {
    await Clipboard.setData(ClipboardData(text: widget.clave));
    avisar('Clave copiada', TipoAviso.bien);
  }

  Future<void> _activar() async {
    if (_codigo.text.length != 6 || _guardando) return;
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      await Servicios.de(context).api.post('/auth/totp/enable', {'code': _codigo.text, 'secret': widget.clave, 'permiso': ?widget.permiso});
      if (mounted) Navigator.pop(context, true);
    } on ErrorApi catch (error) {
      if (!mounted) return;
      _codigo.clear();
      setState(() {
        _error = mensajeDe(error, 'Código inválido. Intenta de nuevo.');
        _guardando = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Column(
      children: [
        const BarraArriba(titulo: 'Vincula tu app', volver: true),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(margen),
            children: [
              if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 16), child: Mensaje(_error!)),
              Caja(
                child: Pila(
                  children: [
                    Text('1. Añade Deliveo EC', style: Letra.subtitulo),
                    Boton('Abrir mi app de autenticación', icono: Trazo.celular, tipo: TipoBoton.borde, alTocar: _abrirApp),
                    Text('¿No se abre? Copia esta clave y pégala en la app, en "Ingresar clave de configuración".', style: Letra.gris),
                    Text(RegExp('.{1,4}').allMatches(widget.clave).map((m) => m[0]).join(' '), style: Letra.cifra(20)),
                    Boton('Copiar clave', icono: Trazo.copiar, tipo: TipoBoton.borde, alTocar: _copiar),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Caja(
                child: Pila(
                  children: [
                    Text('2. Escribe el código que muestra', style: Letra.subtitulo),
                    CampoCodigo('Código de 6 dígitos', control: _codigo, alCambiar: (_) => setState(() {}), alEnviar: _activar),
                  ],
                ),
              ),
            ],
          ),
        ),
        PieFijo(
          child: Boton('Verificar y activar', grande: true, alTocar: _codigo.text.length == 6 ? _activar : null, ocupado: _guardando ? 'Verificando...' : null),
        ),
      ],
    ),
  );
}
