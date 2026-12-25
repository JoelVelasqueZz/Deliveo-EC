import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/estilo.dart';
import 'google.dart';

/// Lo que rodea a las dos apps: el tema, el idioma, los avisos y qué hacer cuando se cierra la sesión.
class AppDeliveo extends StatefulWidget {
  const AppDeliveo({super.key, required this.servicios, required this.titulo, required this.inicio});

  final Servicios servicios;
  final String titulo;
  final Widget inicio;

  @override
  State<AppDeliveo> createState() => _AppDeliveoState();
}

class _AppDeliveoState extends State<AppDeliveo> {
  final _navegador = GlobalKey<NavigatorState>();
  late bool _habiaSesion;
  late final _google = VueltaDeGoogle(widget.servicios, _navegador);

  @override
  void initState() {
    super.initState();
    _habiaSesion = widget.servicios.api.haySesion;
    widget.servicios.api.addListener(_alCambiarSesion);
    _google.empezar();
  }

  void _alCambiarSesion() {
    final api = widget.servicios.api;
    if (api.haySesion == _habiaSesion) return;
    _habiaSesion = api.haySesion;
    if (!api.haySesion) widget.servicios.olvidar();
    // Al entrar o salir de la cuenta, lo que quedaba abierto encima ya no vale
    WidgetsBinding.instance.addPostFrameCallback((_) => _navegador.currentState?.popUntil((ruta) => ruta.isFirst));
    if (!api.haySesion && api.motivoDeCierre != null) avisar(api.motivoDeCierre!, TipoAviso.info);
  }

  @override
  void dispose() {
    widget.servicios.api.removeListener(_alCambiarSesion);
    _google.terminar();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Alcance(
    servicios: widget.servicios,
    child: MaterialApp(
      title: widget.titulo,
      navigatorKey: _navegador,
      debugShowCheckedModeBanner: false,
      theme: temaDeliveo(),
      locale: const Locale('es'),
      supportedLocales: const [Locale('es')],
      localizationsDelegates: const [GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
      // La vuelta de Google trae su propia ruta: la atiende VueltaDeGoogle, no el navegador
      initialRoute: '/',
      home: widget.inicio,
      builder: (context, hijo) => CapaDeAvisos(
        child: DefaultTextStyle(style: Letra.normal, child: hijo!),
      ),
    ),
  );
}

/// Abre otra pantalla.
Future<T?> irA<T>(BuildContext context, Widget pantalla) => Navigator.of(context).push<T>(MaterialPageRoute(builder: (_) => pantalla));

/// Los títulos grandes van en Sansita en la app del cliente y en Asap en la de trabajo, como en la web.
TextStyle tituloDe(BuildContext context, double tamano) => Servicios.de(context).esCliente ? Letra.sansita(tamano) : Letra.asap(tamano, peso: 700, alto: 1.2);
