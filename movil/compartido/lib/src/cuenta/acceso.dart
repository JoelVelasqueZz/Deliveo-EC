import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/api.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/campo.dart';
import '../diseno/comanda.dart';
import '../diseno/estilo.dart';
import '../diseno/icono.dart';
import '../diseno/logo.dart';
import '../diseno/marco.dart';
import '../diseno/piezas.dart';
import '../diseno/trazos.dart';
import 'app.dart';
import 'google.dart';
import 'servidor.dart';

/// El segundo paso que pide el servidor después de la contraseña o de Google.
class Desafio {
  Desafio(Datos d) : id = '${d['challengeId']}', correo = '${d['email'] ?? ''}', porApp = d['twoFactorMethod'] == 'totp';

  final String id;
  final String correo;
  final bool porApp;
}

/// Las pantallas de entrar: la marca arriba, sobre mora y con el papel cortado, y el formulario debajo.
/// Con el teclado abierto la marca se encoge para dejarle sitio.
class MarcoAcceso extends StatelessWidget {
  const MarcoAcceso({super.key, required this.titulo, this.texto, required this.children, this.volver = false, this.lema});

  final String titulo;
  final Widget? texto;
  final List<Widget> children;
  final bool volver;
  final String? lema;

  @override
  Widget build(BuildContext context) {
    final conTeclado = MediaQuery.viewInsetsOf(context).bottom > 0;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: barrasDelSistema(sobreMora: !volver),
      child: Scaffold(
        backgroundColor: Colores.blanco,
        body: Column(
          children: [
            if (volver)
              const BarraArriba(volver: true, titulo: '')
            else
              CustomPaint(
                painter: _Picado(),
                child: SafeArea(
                  bottom: false,
                  child: AnimatedContainer(
                    duration: Movimiento.de(context, 200),
                    curve: Movimiento.curva,
                    width: double.infinity,
                    padding: EdgeInsets.fromLTRB(24, conTeclado ? 12 : 36, 24, conTeclado ? 22 : 44),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _LogoClaro(tamano: conTeclado ? 26 : 38),
                        if (lema != null && !conTeclado) ...[
                          const SizedBox(height: 14),
                          Text(lema!, style: Letra.asap(19, peso: 500, alto: 1.3, color: Colores.blanco)),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            Expanded(
              child: SafeArea(
                top: false,
                child: SingleChildScrollView(
                  keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(24, 20, 24, 24),
                  child: AutofillGroup(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Semantics(header: true, child: Text(titulo, style: tituloDe(context, 28))),
                        if (texto != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: DefaultTextStyle(
                              style: Letra.asap(16, color: Colores.gris),
                              child: texto!,
                            ),
                          ),
                        const SizedBox(height: 20),
                        ...children,
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LogoClaro extends StatelessWidget {
  const _LogoClaro({required this.tamano});

  final double tamano;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Deliveo EC',
    excludeSemantics: true,
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Marca(tamano: tamano, fondo: Colores.blanco),
        SizedBox(width: tamano * 0.3),
        Text(
          'Deliveo',
          textScaler: TextScaler.noScaling,
          style: Letra.sansita(tamano * 0.85, peso: FontWeight.w800, color: Colores.blanco),
        ),
      ],
    ),
  );
}

class _Picado extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    const p = 8.0;
    final picos = (size.width / (2 * p)).round();
    final paso = size.width / picos;
    final camino = Path()
      ..lineTo(size.width, 0)
      ..lineTo(size.width, size.height - p);
    for (var i = picos; i > 0; i--) {
      camino
        ..lineTo((i - 0.5) * paso, size.height)
        ..lineTo((i - 1) * paso, size.height - p);
    }
    canvas.drawPath(camino..close(), Paint()..color = Colores.mora);
  }

  @override
  bool shouldRepaint(_Picado antes) => false;
}

class PantallaEntrar extends StatefulWidget {
  const PantallaEntrar({super.key, this.lema, this.pie, this.volver = false});

  /// Una línea bajo el logo: para quién es la app.
  final String? lema;

  /// Debajo de todo: crear una cuenta, en la app del cliente.
  final Widget? pie;
  final bool volver;

  @override
  State<PantallaEntrar> createState() => _PantallaEntrarState();
}

class _PantallaEntrarState extends State<PantallaEntrar> {
  final _correo = TextEditingController();
  final _clave = TextEditingController();
  final _focoClave = FocusNode();
  String? _error;
  String? _faltaCorreo;
  String? _faltaClave;
  bool _entrando = false;

  @override
  void dispose() {
    _correo.dispose();
    _clave.dispose();
    _focoClave.dispose();
    super.dispose();
  }

  Future<void> _entrar() async {
    final correo = _correo.text.trim();
    setState(() {
      _error = null;
      _faltaCorreo = correo.isEmpty ? 'Escribe tu correo' : null;
      _faltaClave = _clave.text.isEmpty ? 'Escribe tu contraseña' : null;
    });
    if (_faltaCorreo != null || _faltaClave != null || _entrando) return;
    setState(() => _entrando = true);
    final api = Servicios.de(context).api;
    try {
      final datos = await api.pedir('POST', '/auth/login', cuerpo: {'email': correo, 'password': _clave.text}, sinSesion: true);
      if (!mounted) return;
      if (datos['requiresTwoFactor'] == true) {
        unawaited(irA(context, PantallaDosPasos(Desafio(datos))));
      } else {
        FocusScope.of(context).unfocus();
        await api.abrirSesion(datos);
      }
    } on ErrorApi catch (error) {
      if (mounted) setState(() => _error = mensajeDe(error, 'No se pudo iniciar sesión'));
    } finally {
      if (mounted) setState(() => _entrando = false);
    }
  }

  @override
  Widget build(BuildContext context) => MarcoAcceso(
    titulo: 'Iniciar sesión',
    lema: widget.lema,
    volver: widget.volver,
    children: [
      if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 18), child: Mensaje(_error!)),
      Campo(
        'Correo electrónico',
        control: _correo,
        error: _faltaCorreo,
        teclado: TextInputType.emailAddress,
        ejemplo: 'tu@correo.com',
        sugerencias: const [AutofillHints.email],
        alEnviar: _focoClave.requestFocus,
      ),
      Campo(
        'Contraseña',
        control: _clave,
        foco: _focoClave,
        error: _faltaClave,
        clave: true,
        siguiente: false,
        sugerencias: const [AutofillHints.password],
        alEnviar: _entrar,
      ),
      Boton('Entrar', grande: true, alTocar: _entrar, ocupado: _entrando ? 'Entrando...' : null),
      const SizedBox(height: 4),
      Center(
        child: Enlace('¿Olvidaste tu contraseña?', alTocar: () => irA(context, PantallaOlvide(correo: _correo.text.trim()))),
      ),
      ListenableBuilder(
        listenable: Servicios.de(context).api, // cambia con el servidor
        builder: (context, _) => puedeUsarGoogle(Servicios.de(context))
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const _O(),
                  _BotonGoogle(alTocar: () => entrarConGoogle(Servicios.de(context))),
                ],
              )
            : const SizedBox.shrink(),
      ),
      if (widget.pie != null) Padding(padding: const EdgeInsets.only(top: 14), child: widget.pie),
      const Center(child: EnlaceServidor()),
    ],
  );
}

class _O extends StatelessWidget {
  const _O();

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 10),
    child: Row(
      children: [
        const Expanded(child: Divider(color: Colores.linea, height: 1)),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Text('o', style: Letra.gris),
        ),
        const Expanded(child: Divider(color: Colores.linea, height: 1)),
      ],
    ),
  );
}

class _BotonGoogle extends StatelessWidget {
  const _BotonGoogle({required this.alTocar});

  final VoidCallback alTocar;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    construir: (context, pulsado) => Container(
      constraints: const BoxConstraints(minHeight: 56),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: BoxDecoration(
        color: pulsado ? Colores.panel : Colores.blanco,
        borderRadius: Radios.boton,
        border: Border.all(width: 1.5, color: Colores.borde),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          SizedBox.square(dimension: 22, child: CustomPaint(painter: _G())),
          const SizedBox(width: 10),
          Flexible(child: Text('Continuar con Google', style: Letra.asap(17, peso: 600, alto: 1.2))),
        ],
      ),
    ),
  );
}

/// La G de cuatro colores de Google: su marca no se cambia.
class _G extends CustomPainter {
  static final _partes = [
    (
      const Color(0xFFFFC107),
      caminoDe(
        'M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z',
      ),
    ),
    (
      const Color(0xFFFF3D00),
      caminoDe(
        'm6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z',
      ),
    ),
    (
      const Color(0xFF4CAF50),
      caminoDe(
        'M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z',
      ),
    ),
    (
      const Color(0xFF1976D2),
      caminoDe('M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z'),
    ),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 48);
    for (final (color, camino) in _partes) {
      canvas.drawPath(camino, Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(_G antes) => false;
}

class PantallaDosPasos extends StatefulWidget {
  const PantallaDosPasos(this.desafio, {super.key});

  final Desafio desafio;

  @override
  State<PantallaDosPasos> createState() => _PantallaDosPasosState();
}

class _PantallaDosPasosState extends State<PantallaDosPasos> {
  final _codigo = TextEditingController();
  Timer? _reloj;
  late int _falta = widget.desafio.porApp ? 0 : 60;
  String? _error;
  String? _bien;
  bool _comprobando = false;

  @override
  void initState() {
    super.initState();
    _contar();
  }

  void _contar() {
    _reloj?.cancel();
    _reloj = Timer.periodic(const Duration(seconds: 1), (reloj) {
      if (_falta <= 0) return reloj.cancel();
      setState(() => _falta--);
    });
  }

  @override
  void dispose() {
    _reloj?.cancel();
    _codigo.dispose();
    super.dispose();
  }

  Future<void> _verificar() async {
    if (_codigo.text.length != 6 || _comprobando) return;
    setState(() {
      _comprobando = true;
      _error = _bien = null;
    });
    final api = Servicios.de(context).api;
    try {
      final datos = await api.pedir(
        'POST',
        widget.desafio.porApp ? '/auth/totp/verify' : '/auth/2fa/verify',
        cuerpo: {'challengeId': widget.desafio.id, 'code': _codigo.text},
        sinSesion: true,
      );
      await api.abrirSesion(datos);
    } on ErrorApi catch (error) {
      if (!mounted) return;
      _codigo.clear();
      setState(() => _error = mensajeDe(error, 'Código inválido'));
    } finally {
      if (mounted) setState(() => _comprobando = false);
    }
  }

  Future<void> _reenviar() async {
    setState(() => _error = _bien = null);
    try {
      await Servicios.de(context).api.pedir('POST', '/auth/2fa/generate', cuerpo: {'challengeId': widget.desafio.id}, sinSesion: true);
      if (!mounted) return;
      _codigo.clear();
      setState(() {
        _falta = 60;
        _bien = 'Te enviamos otro código. El anterior ya no sirve.';
      });
      _contar();
    } on ErrorApi catch (error) {
      if (mounted) setState(() => _error = mensajeDe(error, 'No se pudo reenviar el código'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.desafio;
    return MarcoAcceso(
      volver: true,
      titulo: 'Verificación en dos pasos',
      texto: d.porApp
          ? const Text('Abre tu app de autenticación y escribe el código de 6 dígitos.')
          : Text.rich(
              TextSpan(
                text: 'Enviamos un código de 6 dígitos a ',
                children: [TextSpan(text: d.correo, style: Letra.fuerte)],
              ),
            ),
      children: [
        if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 18), child: Mensaje(_error!)),
        if (_bien != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 18),
            child: Mensaje(_bien!, tono: Tono.bien),
          ),
        CampoCodigo('Código de verificación', control: _codigo, enfocar: true, alCambiar: (_) => setState(() {}), alEnviar: _verificar),
        Boton('Verificar código', grande: true, alTocar: _codigo.text.length == 6 ? _verificar : null, ocupado: _comprobando ? 'Verificando...' : null),
        const SizedBox(height: 10),
        if (!d.porApp) Boton(_falta > 0 ? 'Reenviar código en $_falta s' : 'Reenviar código', tipo: TipoBoton.fantasma, alTocar: _falta > 0 ? null : _reenviar),
      ],
    );
  }
}

class PantallaOlvide extends StatefulWidget {
  const PantallaOlvide({super.key, this.correo = ''});

  final String correo;

  @override
  State<PantallaOlvide> createState() => _PantallaOlvideState();
}

class _PantallaOlvideState extends State<PantallaOlvide> {
  late final _correo = TextEditingController(text: widget.correo);
  String? _error;
  bool _enviando = false;
  bool _enviado = false;

  @override
  void dispose() {
    _correo.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    if (_correo.text.trim().isEmpty) return setState(() => _error = 'Escribe tu correo');
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      await Servicios.de(context).api.pedir('POST', '/auth/password-reset/request', cuerpo: {'email': _correo.text.trim()}, sinSesion: true);
      if (mounted) setState(() => _enviado = true);
    } on ErrorApi catch (error) {
      if (mounted) setState(() => _error = mensajeDe(error, 'No se pudo enviar el correo'));
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  @override
  Widget build(BuildContext context) => _enviado
      ? MarcoAcceso(
          volver: true,
          titulo: 'Revisa tu correo',
          children: [
            Mensaje('Si ${_correo.text.trim()} está registrado, recibirás un enlace para cambiar tu contraseña.', tono: Tono.bien, icono: Trazo.correo),
            const SizedBox(height: 14),
            Text('El enlace abre la web de Deliveo. Cuando la cambies, vuelve aquí y entra con la nueva.', style: Letra.asap(16, color: Colores.gris)),
            const SizedBox(height: 22),
            Boton('Volver a iniciar sesión', grande: true, alTocar: () => Navigator.pop(context)),
          ],
        )
      : MarcoAcceso(
          volver: true,
          titulo: 'Recuperar contraseña',
          texto: const Text('Escribe tu correo y te enviaremos un enlace para cambiarla.'),
          children: [
            Campo(
              'Correo electrónico',
              control: _correo,
              error: _error,
              teclado: TextInputType.emailAddress,
              ejemplo: 'tu@correo.com',
              sugerencias: const [AutofillHints.email],
              siguiente: false,
              alEnviar: _enviar,
            ),
            Boton('Enviar enlace', grande: true, alTocar: _enviar, ocupado: _enviando ? 'Enviando...' : null),
          ],
        );
}

/// La cuenta existe, pero no es para esta app. Se explica en vez de dejarla entrar a medias.
class PantallaOtraCuenta extends StatelessWidget {
  const PantallaOtraCuenta({super.key, required this.titulo, required this.texto});

  final String titulo;
  final String texto;

  @override
  Widget build(BuildContext context) {
    final api = Servicios.de(context).api;
    return Scaffold(
      body: Column(
        children: [
          const BarraArriba(cabeza: Logo()),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(margen, 24, margen, 24),
              child: Comanda(
                filo: FiloComanda.nueva,
                child: Pila(
                  children: [
                    Text(titulo, style: Letra.titulo),
                    Text(texto, style: Letra.normal),
                    Dato(Trazo.persona, '${api.usuario?.nombre}\n${api.usuario?.correo}'),
                    const SizedBox(height: 4),
                    Boton(
                      'Entrar con otra cuenta',
                      grande: true,
                      alTocar: () {
                        quitarAvisos();
                        api.cerrarSesion();
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
