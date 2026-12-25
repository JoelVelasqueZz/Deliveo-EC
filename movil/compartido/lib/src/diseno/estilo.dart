import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Los colores de frontend/src/compartido/estilos/sistema-diseno.css.
/// Mora para lo que se pulsa, maracuyá para lo que pide atención, hoja para lo que está bien.
abstract final class Colores {
  static const mora = Color(0xFF6E1538);
  static const moraFuerte = Color(0xFF52102A);
  static const moraSuave = Color(0xFFF8EBF0);
  static const maracuya = Color(0xFFFFC02E);
  static const maracuyaSuave = Color(0xFFFFF1CB);
  static const maracuyaTexto = Color(0xFF694500);
  static const hoja = Color(0xFF1B7346);
  static const hojaFuerte = Color(0xFF135535);
  static const hojaSuave = Color(0xFFE2F3EA);
  static const rojo = Color(0xFFB3261E);
  static const rojoFuerte = Color(0xFF8C1D17);
  static const rojoSuave = Color(0xFFFCEBE9);
  static const tinta = Color(0xFF2A0F1B);
  static const gris = Color(0xFF6B5961);
  static const linea = Color(0xFFE6DEE2);
  static const lineaCampo = Color(0xFF93838B);
  static const panel = Color(0xFFF6F2F4);
  static const blanco = Color(0xFFFFFFFF);

  static const borde = Color(0xFFCBBCC3);
  static const desactivado = Color(0xFFEBE4E7);
  static const corte = Color(0xFFD8CCD2);
  static const talon = Color(0xFFBFAEB6);
  static const estrella = Color(0xFFD18A00);
  static const foco = Color(0xFFE9C8D5);
  static const bienSobreTinta = Color(0xFF7FD6A5);
  static const velo = Color(0x8C2A0F1B);
}

/// Campos y etiquetas, botones y tarjetas, fotos y ventanas.
abstract final class Radios {
  static const campo = BorderRadius.all(Radius.circular(4));
  static const boton = BorderRadius.all(Radius.circular(8));
  static const ventana = BorderRadius.all(Radius.circular(14));
}

const sombra = [
  BoxShadow(color: Color(0x142A0F1B), offset: Offset(0, 1), blurRadius: 2),
  BoxShadow(color: Color(0x292A0F1B), offset: Offset(0, 14), blurRadius: 34),
];

/// La hora y la batería, claras sobre mora u oscuras sobre blanco. Abajo, siempre blanco.
SystemUiOverlayStyle barrasDelSistema({required bool sobreMora}) => (sobreMora ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
  statusBarColor: const Color(0x00000000),
  systemNavigationBarColor: Colores.blanco,
  systemNavigationBarIconBrightness: Brightness.dark,
);

/// Margen a los lados de cada pantalla.
const margen = 16.0;

/// Todo dura menos de 300 ms, nada se mueve solo y nadie espera a que termine.
abstract final class Movimiento {
  static const curva = Cubic(0.2, 0.8, 0.2, 1);

  static bool quieto(BuildContext context) => MediaQuery.disableAnimationsOf(context);

  /// Cero si la persona pidió quitar las animaciones.
  static Duration de(BuildContext context, int milisegundos) => quieto(context) ? Duration.zero : Duration(milliseconds: milisegundos);
}

/// Asap para todo; Sansita solo en los títulos de la app del cliente.
abstract final class Letra {
  static const _familia = 'packages/compartido/Asap';
  static const _tabular = [FontFeature.tabularFigures()];

  static TextStyle asap(double tamano, {double peso = 400, double ancho = 100, double alto = 1.4, Color color = Colores.tinta, bool cifras = false}) =>
      TextStyle(
        fontFamily: _familia,
        fontSize: tamano,
        height: alto,
        letterSpacing: 0, // sin esto hereda la separación de Material
        color: color,
        // Los dos: con el peso normal elige bien el lector y con el eje se dibuja
        fontWeight: FontWeight.values[(peso / 100).round() - 1],
        fontVariations: [FontVariation('wght', peso), FontVariation('wdth', ancho)],
        fontFeatures: cifras ? _tabular : null,
        decoration: TextDecoration.none,
        leadingDistribution: TextLeadingDistribution.even,
      );

  static final chica = asap(13);
  static final menor = asap(15);
  static final normal = asap(16);
  static final fuerte = asap(16, peso: 600);
  static final gris = asap(15, color: Colores.gris);
  static final subtitulo = asap(19, peso: 700, alto: 1.2);
  static final titulo = asap(24, peso: 700, alto: 1.2);

  /// Números de pedido y montos: estrechos, como en una comanda.
  static TextStyle cifra(double tamano, {Color color = Colores.tinta}) => asap(tamano, peso: 700, ancho: 78, alto: 1.1, color: color, cifras: true);

  static TextStyle sansita(double tamano, {Color color = Colores.tinta, FontWeight peso = FontWeight.w700}) => TextStyle(
    fontFamily: 'packages/compartido/Sansita',
    fontSize: tamano,
    height: 1.15,
    letterSpacing: 0,
    fontWeight: peso,
    color: color,
    decoration: TextDecoration.none,
  );
}

/// El tema solo ajusta lo que Flutter pinta por su cuenta: la selección de texto, el cursor y las páginas.
ThemeData temaDeliveo() => ThemeData(
  fontFamily: 'packages/compartido/Asap',
  scaffoldBackgroundColor: Colores.panel,
  splashFactory: NoSplash.splashFactory,
  highlightColor: Colors.transparent,
  colorScheme: const ColorScheme.light(
    primary: Colores.mora,
    onPrimary: Colores.blanco,
    secondary: Colores.maracuya,
    onSecondary: Colores.tinta,
    surface: Colores.blanco,
    onSurface: Colores.tinta,
    error: Colores.rojo,
  ),
  textSelectionTheme: const TextSelectionThemeData(cursorColor: Colores.mora, selectionColor: Color(0x99FFC02E), selectionHandleColor: Colores.mora),
  pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.android: _Entrada()}),
  textTheme: TextTheme(bodyLarge: Letra.normal, bodyMedium: Letra.normal),
);

/// Una pantalla nueva entra desde la derecha, corta y sin rebote.
class _Entrada extends PageTransitionsBuilder {
  const _Entrada();

  @override
  Duration get transitionDuration => const Duration(milliseconds: 220);

  @override
  Widget buildTransitions<T>(PageRoute<T> route, BuildContext context, Animation<double> animation, Animation<double> secondary, Widget child) {
    if (Movimiento.quieto(context)) return child;
    final a = CurvedAnimation(parent: animation, curve: Movimiento.curva, reverseCurve: Curves.easeIn);
    return FadeTransition(
      opacity: a,
      child: SlideTransition(
        position: Tween(begin: const Offset(0.12, 0), end: Offset.zero).animate(a),
        child: child,
      ),
    );
  }
}
