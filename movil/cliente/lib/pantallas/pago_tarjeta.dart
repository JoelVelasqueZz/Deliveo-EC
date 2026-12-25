import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/tienda.dart';
import '../datos/validar_tarjeta.dart';

/// Pago con tarjeta guardada o nueva. Lo usan un pedido y la propina de después.
///
/// "alPagar" recibe `card_id` o `last_four`. Devuelve si se cobró; un error se enseña aquí. El número completo y el código
/// de seguridad no salen del celular.
class PantallaPagoTarjeta extends StatefulWidget {
  const PantallaPagoTarjeta({super.key, required this.monto, required this.alPagar, this.titulo = 'Pagar con tarjeta'});

  /// Se vuelve a preguntar tras cada intento: el total pudo cambiar.
  final double Function() monto;
  final Future<bool> Function(Datos tarjeta) alPagar;
  final String titulo;

  @override
  State<PantallaPagoTarjeta> createState() => _PantallaPagoTarjetaState();
}

class _PantallaPagoTarjetaState extends State<PantallaPagoTarjeta> {
  late final _api = Tienda.de(context).api;
  final _numero = TextEditingController();
  final _titular = TextEditingController();
  final _vence = TextEditingController();
  final _cvv = TextEditingController();
  final _cvvGuardada = TextEditingController();
  List<Tarjeta>? _guardadas;
  Tarjeta? _elegida;
  bool _nueva = false;
  bool _recordar = false;
  bool _revisado = false;
  bool _pagando = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  @override
  void dispose() {
    for (final c in [_numero, _titular, _vence, _cvv, _cvvGuardada]) {
      c.dispose();
    }
    super.dispose();
  }

  static bool _vencida(Tarjeta t) => t.ano * 12 + t.mes < ahora().year * 12 + ahora().month;

  Future<void> _cargar() async {
    var tarjetas = const <Tarjeta>[];
    try {
      tarjetas = Tarjeta.lista(await _api.get('/cards'));
    } on ErrorApi catch (e) {
      debugPrint('Sin tarjetas guardadas: ${e.estado}'); // se puede pagar con otra
    }
    if (!mounted) return;
    final sirven = tarjetas.where((t) => !_vencida(t));
    setState(() {
      _guardadas = tarjetas;
      _elegida = sirven.where((t) => t.principal).firstOrNull ?? sirven.firstOrNull;
      _nueva = _elegida == null;
    });
  }

  String get _tipo => tipoDe(_numero.text);
  bool get _numeroBien => numeroValido(_numero.text);
  bool get _titularBien => _titular.text.trim().length >= 3;
  bool get _cvvBien => _cvv.text.length == largoCvv(_tipo);
  bool get _cvvGuardadaBien => _cvvGuardada.text.length == largoCvv(_elegida?.tipo ?? '');

  Future<void> _pagar() async {
    if (_pagando) return;
    final vence = FormatoVence.leer(_vence.text);
    final listo = _nueva ? _numeroBien && _titularBien && vence != null && _cvvBien : _elegida != null && _cvvGuardadaBien;
    if (!listo) return setState(() => _revisado = true);
    FocusScope.of(context).unfocus();
    setState(() {
      _pagando = true;
      _error = null;
    });
    final digitos = _numero.text.replaceAll(' ', '');
    try {
      final cobrado = await widget.alPagar(_nueva ? {'last_four': digitos.substring(digitos.length - 4)} : {'card_id': _elegida!.id});
      if (cobrado && _nueva && _recordar) await _guardar(digitos.substring(digitos.length - 4), vence!);
      if (mounted) Navigator.pop(context, cobrado);
    } catch (error) {
      if (error is! ErrorApi) debugPrint('Fallo inesperado al pagar: $error');
      if (mounted) {
        setState(() {
          _error = mensajeDe(error, 'No se pudo procesar el pago');
          _pagando = false;
        });
      }
    }
  }

  Future<void> _guardar(String ultimos, (int, int) vence) async {
    try {
      await _api.post('/cards', {
        'card_type': _tipo,
        'last_four_digits': ultimos,
        'cardholder_name': _titular.text.trim(),
        'expiry_month': vence.$1,
        'expiry_year': vence.$2,
      });
    } on ErrorApi catch (e) {
      // El pago ya está hecho: no guardar la tarjeta no lo cambia
      debugPrint('No se pudo guardar la tarjeta: ${e.estado}');
    }
  }

  @override
  Widget build(BuildContext context) {
    final guardadas = _guardadas;
    return PopScope(
      canPop: !_pagando,
      child: Scaffold(
        backgroundColor: Colores.blanco,
        body: Column(
          children: [
            BarraArriba(titulo: widget.titulo, volver: true, alVolver: _pagando ? () {} : null),
            Expanded(
              child: guardadas == null
                  ? const Cargando('Buscando tus tarjetas...')
                  : SingleChildScrollView(
                      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                      padding: const EdgeInsets.fromLTRB(margen, 20, margen, 24),
                      child: AbsorbPointer(
                        absorbing: _pagando,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            if (guardadas.isNotEmpty) ...[
                              for (final t in guardadas)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 10),
                                  child: Opcion(
                                    icono: Trazo.tarjeta,
                                    nombre: t.nombre,
                                    detalle: '${t.titular}, ${_vencida(t) ? 'venció en' : 'vence en'} ${t.vence}',
                                    elegida: !_nueva && _elegida?.id == t.id,
                                    alElegir: _vencida(t)
                                        ? null
                                        : () => setState(() {
                                            _nueva = false;
                                            _elegida = t;
                                            _cvvGuardada.clear();
                                          }),
                                  ),
                                ),
                              Opcion(icono: Trazo.mas, nombre: 'Otra tarjeta', elegida: _nueva, alElegir: () => setState(() => _nueva = true)),
                              const SizedBox(height: 22),
                            ],
                            if (_nueva)
                              ..._camposNueva()
                            else
                              Campo(
                                'Código de seguridad (CVV)',
                                control: _cvvGuardada,
                                teclado: TextInputType.number,
                                ejemplo: largoCvv(_elegida!.tipo) == 4 ? '1234' : '123',
                                formatos: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(largoCvv(_elegida!.tipo))],
                                siguiente: false,
                                alEnviar: _pagar,
                                pista: 'Los ${largoCvv(_elegida!.tipo)} números que no están con el resto.',
                                error: _revisado && !_cvvGuardadaBien ? 'Escribe los ${largoCvv(_elegida!.tipo)} números' : null,
                              ),
                          ],
                        ),
                      ),
                    ),
            ),
            if (guardadas != null)
              PieFijo(
                child: Pila(
                  hueco: 10,
                  children: [
                    if (_error != null) Mensaje(_error!),
                    Boton('Pagar ${dinero(widget.monto())}', grande: true, alTocar: _pagar, ocupado: _pagando ? 'Procesando el pago...' : null),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  List<Widget> _camposNueva() => [
    AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Campo(
            'Número de tarjeta',
            control: _numero,
            teclado: TextInputType.number,
            ejemplo: '1234 5678 9012 3456',
            sugerencias: const [AutofillHints.creditCardNumber],
            formatos: [_FormatoNumero()],
            alCambiar: (_) => setState(() {}),
            derecha: _tipo == 'unknown'
                ? null
                : Padding(
                    padding: const EdgeInsets.only(right: 12),
                    child: Text(Tarjeta.nombres[_tipo]!, style: Letra.asap(15, peso: 600, color: Colores.mora)),
                  ),
            error: _revisado && !_numeroBien ? 'Revisa el número de la tarjeta' : null,
          ),
          Campo(
            'Nombre del titular',
            control: _titular,
            ejemplo: 'Como aparece en la tarjeta',
            mayusculas: TextCapitalization.characters,
            sugerencias: const [AutofillHints.creditCardName],
            error: _revisado && !_titularBien ? 'Escribe el nombre como sale en la tarjeta' : null,
          ),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Campo(
                  'Vence',
                  control: _vence,
                  teclado: TextInputType.number,
                  ejemplo: 'MM/AA',
                  sugerencias: const [AutofillHints.creditCardExpirationDate],
                  formatos: [FormatoVence()],
                  error: _revisado && FormatoVence.leer(_vence.text) == null ? 'Revisa la fecha' : null,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Campo(
                  'CVV',
                  control: _cvv,
                  teclado: TextInputType.number,
                  ejemplo: largoCvv(_tipo) == 4 ? '1234' : '123',
                  sugerencias: const [AutofillHints.creditCardSecurityCode],
                  formatos: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(largoCvv(_tipo))],
                  siguiente: false,
                  alEnviar: _pagar,
                  error: _revisado && !_cvvBien ? 'Son ${largoCvv(_tipo)} números' : null,
                ),
              ),
            ],
          ),
        ],
      ),
    ),
    Casilla('Guardar esta tarjeta para otros pedidos', marcada: _recordar, alCambiar: (v) => setState(() => _recordar = v)),
    const SizedBox(height: 8),
    Text('El pago es simulado: no uses una tarjeta real.', style: Letra.gris),
    Align(
      alignment: Alignment.centerLeft,
      child: Enlace('Ver tarjetas de prueba', alTocar: _pruebas),
    ),
  ];

  Future<void> _pruebas() async {
    const tarjetas = [
      ('Visa', '4111 1111 1111 1111'),
      ('Mastercard', '5500 0000 0000 0004'),
      ('American Express', '3400 0000 0000 009'),
      ('Siempre rechazada', '4000 0000 0000 0002'),
    ];
    final numero = await abrirHoja<String>(
      context,
      (context) => Hoja(
        titulo: 'Tarjetas de prueba',
        relleno: const EdgeInsets.only(top: 8, bottom: 12),
        child: Renglones([
          for (final (nombre, n) in tarjetas) Renglon(icono: Trazo.tarjeta, nombre: nombre, detalle: n, alTocar: () => Navigator.pop(context, n)),
        ]),
      ),
    );
    if (numero != null) setState(() => _numero.text = conEspacios(numero));
  }
}

class _FormatoNumero extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue antes, TextEditingValue ahora) {
    var n = ahora.text.replaceAll(RegExp(r'\D'), '');
    if (n.length > 16) n = n.substring(0, 16);
    final texto = conEspacios(n);
    // El cursor se queda tras los mismos números, aunque se corrija en medio
    final delante = ahora.text.substring(0, ahora.selection.end.clamp(0, ahora.text.length)).replaceAll(RegExp(r'\D'), '').length.clamp(0, n.length);
    var i = 0;
    for (var vistos = 0; i < texto.length && vistos < delante; i++) {
      if (texto[i] != ' ') vistos++;
    }
    return TextEditingValue(
      text: texto,
      selection: TextSelection.collapsed(offset: i),
    );
  }
}
