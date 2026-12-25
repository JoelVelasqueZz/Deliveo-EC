import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../datos/api.dart';
import '../datos/formato.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/campo.dart';
import '../diseno/estilo.dart';
import '../diseno/hoja.dart';
import '../diseno/piezas.dart';
import '../diseno/trazos.dart';
import 'cuenta.dart';

class Tarjeta {
  Tarjeta(Datos d)
    : id = '${d['id']}',
      tipo = '${d['card_type'] ?? ''}',
      ultimos = '${d['last_four_digits'] ?? ''}',
      titular = '${d['cardholder_name'] ?? ''}',
      mes = numero(d['expiry_month']).toInt(),
      ano = numero(d['expiry_year']).toInt(),
      principal = d['is_default'] == true;

  final String id;
  final String tipo;
  final String ultimos;
  final String titular;
  final int mes;
  final int ano;
  final bool principal;

  static const nombres = {'visa': 'Visa', 'mastercard': 'Mastercard', 'amex': 'American Express', 'discover': 'Discover'};
  String get nombre => '${nombres[tipo] ?? tipo} •••• $ultimos';
  String get vence => '${mes.toString().padLeft(2, '0')}/$ano';

  static List<Tarjeta> lista(Datos d) => [for (final a in (d['cards'] as List? ?? const [])) Tarjeta((a as Map).cast())];
}

/// Pone la barra sola: "1230" se ve "12/30".
class FormatoVence extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue antes, TextEditingValue ahora) {
    var cifras = ahora.text.replaceAll(RegExp(r'\D'), '');
    if (cifras.length > 4) cifras = cifras.substring(0, 4);
    final texto = cifras.length > 2 ? '${cifras.substring(0, 2)}/${cifras.substring(2)}' : cifras;
    return TextEditingValue(
      text: texto,
      selection: TextSelection.collapsed(offset: texto.length),
    );
  }

  /// El mes y el año de "12/30", o nulo si no es una fecha que sirva todavía.
  static (int mes, int ano)? leer(String texto) {
    final partes = RegExp(r'^(\d{2})/(\d{2})$').firstMatch(texto);
    if (partes == null) return null;
    final mes = int.parse(partes[1]!);
    final ano = 2000 + int.parse(partes[2]!);
    final hoy = ahora();
    if (mes < 1 || mes > 12 || ano * 12 + mes < hoy.year * 12 + hoy.month || ano > hoy.year + 20) return null;
    return (mes, ano);
  }
}

class PantallaTarjetas extends StatelessWidget {
  const PantallaTarjetas({super.key});

  @override
  Widget build(BuildContext context) => PantallaGuardados<Tarjeta>(
    titulo: 'Tarjetas',
    icono: Trazo.tarjeta,
    vacio: ('Sin tarjetas', 'Guarda una para pagar más rápido. Solo se guardan sus últimos 4 dígitos.'),
    ruta: '/cards',
    leer: Tarjeta.lista,
    nuevo: 'Nueva tarjeta',
    formulario: (_) => const HojaTarjeta(),
    ficha: (t, acciones) => FichaGuardada(
      icono: Trazo.tarjeta,
      titulo: t.nombre,
      lineas: ['${t.titular}, vence en ${t.vence}'],
      principal: t.principal,
      acciones: [
        if (!t.principal)
          Flexible(
            child: Boton('Hacer principal', ancho: false, tipo: TipoBoton.fantasma, alTocar: () => acciones.principal(t.id, 'Tarjeta principal cambiada')),
          ),
        BotonIcono(
          Trazo.borrar,
          nombre: 'Eliminar la tarjeta terminada en ${t.ultimos}',
          color: Colores.gris,
          alTocar: () => acciones.eliminar(t.id, '¿Eliminar esta tarjeta?', 'Tarjeta eliminada'),
        ),
      ],
    ),
  );
}

class HojaTarjeta extends StatefulWidget {
  const HojaTarjeta({super.key});

  @override
  State<HojaTarjeta> createState() => _HojaTarjetaState();
}

class _HojaTarjetaState extends State<HojaTarjeta> {
  final _ultimos = TextEditingController();
  final _titular = TextEditingController();
  final _vence = TextEditingController();
  String _tipo = 'visa';
  bool _principal = false;
  bool _revisado = false;
  bool _guardando = false;
  String? _error;

  @override
  void dispose() {
    _ultimos.dispose();
    _titular.dispose();
    _vence.dispose();
    super.dispose();
  }

  Future<void> _guardar() async {
    final vence = FormatoVence.leer(_vence.text);
    if (_guardando || _ultimos.text.length != 4 || _titular.text.trim().isEmpty || vence == null) return setState(() => _revisado = true);
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      await Servicios.de(context).api.post('/cards', {
        'card_type': _tipo,
        'last_four_digits': _ultimos.text,
        'cardholder_name': _titular.text.trim(),
        'expiry_month': vence.$1,
        'expiry_year': vence.$2,
        'is_default': _principal,
      });
      avisar('Tarjeta guardada', TipoAviso.bien);
      if (mounted) Navigator.pop(context, true);
    } on ErrorApi catch (error) {
      if (mounted) {
        setState(() {
          _error = mensajeDe(error, 'No se pudo guardar la tarjeta');
          _guardando = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: 'Nueva tarjeta',
    ocupada: _guardando,
    pie: [Boton('Guardar', alTocar: _guardar, ocupado: _guardando ? 'Guardando...' : null)],
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 16), child: Mensaje(_error!)),
        Text('Tipo de tarjeta', style: Letra.asap(15, peso: 600)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [for (final t in Tarjeta.nombres.entries) Ficha(t.value, elegida: _tipo == t.key, alTocar: () => setState(() => _tipo = t.key))],
        ),
        const SizedBox(height: 18),
        Campo(
          'Últimos 4 dígitos',
          control: _ultimos,
          teclado: TextInputType.number,
          ejemplo: '1234',
          formatos: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(4)],
          pista: 'Nunca pedimos el número completo para guardarla.',
          error: _revisado && _ultimos.text.length != 4 ? 'Escribe los 4 últimos números' : null,
        ),
        Campo(
          'Nombre del titular',
          control: _titular,
          mayusculas: TextCapitalization.characters,
          sugerencias: const [AutofillHints.creditCardName],
          error: _revisado && _titular.text.trim().isEmpty ? 'Escribe el nombre como sale en la tarjeta' : null,
        ),
        Campo(
          'Fecha de expiración',
          control: _vence,
          teclado: TextInputType.number,
          ejemplo: 'MM/AA',
          formatos: [FormatoVence()],
          siguiente: false,
          alEnviar: _guardar,
          error: _revisado && FormatoVence.leer(_vence.text) == null ? 'Escribe el mes y el año, y que no esté vencida' : null,
        ),
        Casilla('Usar como tarjeta principal', marcada: _principal, alCambiar: (v) => setState(() => _principal = v)),
      ],
    ),
  );
}
