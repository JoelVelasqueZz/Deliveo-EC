import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../datos/api.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import 'acceso.dart';

/// El secreto que esta app guarda y el reto que manda. Solo quien tiene el secreto puede usar la vuelta de Google,
/// aunque otra app del celular escuche la misma dirección.
class RetoGoogle {
  RetoGoogle._(this.verificador);

  factory RetoGoogle.nuevo() {
    final azar = Random.secure();
    return RetoGoogle._(_texto(List.generate(32, (_) => azar.nextInt(256))));
  }

  @visibleForTesting
  factory RetoGoogle.de(String verificador) = RetoGoogle._;

  final String verificador;
  String get reto => _texto(sha256.convert(ascii.encode(verificador)).bytes);

  static String _texto(List<int> bytes) => base64Url.encode(bytes).replaceAll('=', '');
}

const _guardado = 'google';

/// Google no devuelve a nadie a una dirección con números, como la de una computadora del wifi: solo a localhost o a un dominio.
bool puedeUsarGoogle(Servicios servicios) => InternetAddress.tryParse(Uri.parse(servicios.api.base).host) == null;

/// Abre Google en el navegador. La app sigue en [VueltaDeGoogle] cuando el navegador la llama.
Future<void> entrarConGoogle(Servicios servicios) async {
  final reto = RetoGoogle.nuevo();
  // Android puede cerrar la app mientras se elige la cuenta: el secreto queda guardado
  await servicios.api.almacen.guardar(_guardado, reto.verificador);
  final direccion = Uri.parse('${servicios.api.base}/auth/google').replace(queryParameters: {'app': servicios.app, 'reto': reto.reto});
  try {
    if (await launchUrl(direccion, mode: LaunchMode.externalApplication)) return;
  } catch (error) {
    debugPrint('No se pudo abrir el navegador: ${error.runtimeType}');
  }
  avisar('No se pudo abrir el navegador para entrar con Google');
}

/// Recibe "ec.deliveo.repartidor://google?code=..." y abre la sesión.
class VueltaDeGoogle with WidgetsBindingObserver {
  VueltaDeGoogle(this.servicios, this.navegador);

  final Servicios servicios;
  final GlobalKey<NavigatorState> navegador;

  void empezar() {
    WidgetsBinding.instance.addObserver(this);
    // Si Android había cerrado la app, la dirección llega como la primera ruta
    final primera = Uri.tryParse(WidgetsBinding.instance.platformDispatcher.defaultRouteName);
    if (primera != null && _esMia(primera)) WidgetsBinding.instance.addPostFrameCallback((_) => _atender(primera));
  }

  void terminar() => WidgetsBinding.instance.removeObserver(this);

  bool _esMia(Uri uri) => uri.scheme == 'ec.deliveo.${servicios.app}' && uri.host == 'google';

  @override
  Future<bool> didPushRouteInformation(RouteInformation routeInformation) async {
    if (!_esMia(routeInformation.uri)) return false;
    await _atender(routeInformation.uri);
    return true;
  }

  Future<void> _atender(Uri uri) async {
    final api = servicios.api;
    final verificador = await api.almacen.leer(_guardado);
    await api.almacen.borrar(_guardado);
    final codigo = uri.queryParameters['code'];
    if (codigo == null || verificador == null) {
      return avisar(switch (uri.queryParameters['error']) {
        'google_no_configurado' => 'Entrar con Google no está configurado. Usa tu correo y contraseña.',
        _ => 'No se pudo entrar con Google. Inténtalo de nuevo.',
      });
    }
    try {
      final datos = await api.pedir('POST', '/auth/google/exchange', cuerpo: {'code': codigo, 'verificador': verificador}, sinSesion: true);
      if (datos['requiresTwoFactor'] == true) {
        unawaited(navegador.currentState?.push(MaterialPageRoute<void>(builder: (_) => PantallaDosPasos(Desafio(datos)))));
      } else {
        await api.abrirSesion(datos);
      }
    } on ErrorApi catch (error) {
      avisar(mensajeDe(error, 'No se pudo entrar con Google. Inténtalo de nuevo.'));
    }
  }
}
