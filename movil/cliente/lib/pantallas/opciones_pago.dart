import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/menu.dart';
import '../datos/pedido.dart';
import '../piezas/cupon.dart';

/// Las direcciones guardadas y, al final, escribir otra.
class HojaElegirDireccion extends StatelessWidget {
  const HojaElegirDireccion(this.guardadas, this.actual, {super.key});

  final List<Direccion> guardadas;
  final Direccion? actual;

  @override
  Widget build(BuildContext context) => guardadas.isEmpty
      ? const _HojaOtraDireccion()
      : Hoja(
          titulo: '¿A dónde te lo llevamos?',
          child: Pila(
            hueco: 10,
            children: [
              for (final d in guardadas)
                Opcion(
                  icono: Trazo.ubicacion,
                  nombre: d.calle,
                  detalle: [d.ciudad, if (d.referencia.isNotEmpty) d.referencia].join(', '),
                  elegida: actual?.id == d.id,
                  alElegir: () => Navigator.pop(context, d),
                ),
              Boton(
                'Otra dirección',
                icono: Trazo.mas,
                tipo: TipoBoton.fantasma,
                alTocar: () async {
                  final d = await abrirHoja<Direccion>(context, (_) => const _HojaOtraDireccion());
                  if (d != null && context.mounted) Navigator.pop(context, d);
                },
              ),
            ],
          ),
        );
}

class _HojaOtraDireccion extends StatefulWidget {
  const _HojaOtraDireccion();

  @override
  State<_HojaOtraDireccion> createState() => _HojaOtraDireccionState();
}

class _HojaOtraDireccionState extends State<_HojaOtraDireccion> {
  final _campos = CamposDireccion();
  bool _guardar = true;
  bool _ocupada = false;

  @override
  void dispose() {
    _campos.cerrar();
    super.dispose();
  }

  Future<void> _listo() async {
    if (_ocupada || !_campos.revisar()) return setState(() {});
    if (_guardar) {
      setState(() => _ocupada = true);
      try {
        await Servicios.de(context).api.post('/addresses', {..._campos.datos, 'is_default': false});
      } on ErrorApi catch (e) {
        // Para este pedido sirve igual
        avisar(mensajeDe(e, 'No se guardó en tu cuenta, pero la usamos en este pedido'), TipoAviso.info);
      }
    }
    if (!mounted) return;
    setState(() => _ocupada = false);
    // Con la hoja libre otra vez: ocupada no se deja cerrar
    WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? Navigator.pop(context, Direccion(_campos.datos)) : null);
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: '¿A dónde te lo llevamos?',
    ocupada: _ocupada,
    pie: [Boton('Usar esta dirección', alTocar: _listo, ocupado: _ocupada ? 'Guardando...' : null)],
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ..._campos.dibujar(alEnviar: _listo),
        Casilla('Guardarla para otros pedidos', marcada: _guardar, alCambiar: (v) => setState(() => _guardar = v)),
      ],
    ),
  );
}

/// En mano, afuera o en la puerta, y lo que deba saber el repartidor.
class HojaForma extends StatefulWidget {
  const HojaForma(this.actual, this.instrucciones, {super.key, required this.enEfectivo});

  final FormaEntrega actual;
  final String instrucciones;
  final bool enEfectivo;

  @override
  State<HojaForma> createState() => _HojaFormaState();
}

class _HojaFormaState extends State<HojaForma> {
  late var _forma = widget.actual;
  late final _texto = TextEditingController(text: widget.instrucciones);

  @override
  void dispose() {
    _texto.dispose();
    super.dispose();
  }

  void _listo() => Navigator.pop(context, (_forma, _texto.text.trim()));

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: '¿Cómo te lo entregamos?',
    pie: [Boton('Listo', alTocar: _listo)],
    child: Pila(
      hueco: 10,
      children: [
        for (final f in FormaEntrega.values)
          Opcion(icono: f.icono, nombre: f.nombre, detalle: f.detalle, elegida: _forma == f, alElegir: () => setState(() => _forma = f)),
        if (_forma == FormaEntrega.puerta && widget.enEfectivo)
          const Mensaje('En la puerta no se puede cobrar en efectivo: el pago pasa a tarjeta.', tono: Tono.pide, icono: Trazo.info),
        const SizedBox(height: 2),
        Campo(
          'Indicaciones para el repartidor',
          control: _texto,
          opcional: true,
          ejemplo: 'Timbre del segundo piso',
          maximo: 300,
          mayusculas: TextCapitalization.sentences,
          siguiente: false,
          alEnviar: _listo,
        ),
      ],
    ),
  );
}

/// Ahora o a una hora de los próximos 7 días. Las horas las da el servidor, según el horario del restaurante.
class HojaCuando extends StatefulWidget {
  const HojaCuando(this.restaurante, this.actual, {super.key, required this.retiro, required this.minutos, this.motivo});

  final String restaurante;
  final String? actual;
  final bool retiro;
  final int minutos;

  /// Por qué no se puede ahora.
  final String? motivo;

  @override
  State<HojaCuando> createState() => _HojaCuandoState();
}

class _HojaCuandoState extends State<HojaCuando> {
  late final _horario = Cargador<List<List<String>>>(
    pedir: () => Servicios.de(context).api.get('/menu/restaurants/${widget.restaurante}/schedule'),
    leer: (d) => lista(d['days'], (x) => [for (final h in (x['times'] as List)) '$h']).where((horas) => horas.isNotEmpty).toList(),
  );
  late String? _hora = widget.actual;
  int _dia = 0;

  @override
  void initState() {
    super.initState();
    _horario.addListener(_ubicar);
    _horario.empezar();
  }

  @override
  void dispose() {
    _horario.dispose();
    super.dispose();
  }

  /// Vuelve al día que ya estaba elegido.
  void _ubicar() {
    final i = _horario.datos?.indexWhere((horas) => horas.contains(widget.actual)) ?? -1;
    if (i >= 0) _dia = i;
    _horario.removeListener(_ubicar);
  }

  /// "Hoy", "Mañana" o "Sáb 26".
  static String _corto(String hora) {
    final d = dia(hora);
    if (!d.contains(',')) return mayuscula(d);
    final partes = d.split(RegExp(r'[, ]+'));
    return '${mayuscula(partes[0].substring(0, 3))} ${partes[1]}';
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _horario,
    builder: (context, _) {
      final dias = _horario.datos;
      return Hoja(
        titulo: widget.retiro ? '¿Cuándo lo retiras?' : '¿Para cuándo?',
        pie: [
          Boton(
            _hora == null ? 'Lo antes posible' : mayuscula(diaYHora(_hora)),
            alTocar: _hora == null && widget.motivo != null ? null : () => Navigator.pop(context, (hora: _hora)),
          ),
        ],
        child: Pila(
          children: [
            Opcion(
              icono: Trazo.reloj,
              nombre: 'Lo antes posible',
              detalle: widget.motivo ?? (widget.minutos > 0 && widget.actual == null ? 'Unos ${widget.minutos} minutos' : 'En cuanto esté listo'),
              elegida: _hora == null,
              alElegir: widget.motivo != null ? null : () => setState(() => _hora = null),
            ),
            Text('O elige una hora', style: Letra.subtitulo),
            if (dias == null)
              _horario.error == null
                  ? const Cargando('Buscando horas...')
                  : Mensaje(
                      mensajeDe(_horario.error!, 'No pudimos cargar las horas.'),
                      accion: Boton('Intentar de nuevo', ancho: false, tipo: TipoBoton.borde, alTocar: _horario.cargar),
                    )
            else if (dias.isEmpty)
              const Mensaje('No hay horas disponibles', tono: Tono.pide)
            else ...[
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final (i, horas) in dias.indexed)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: Ficha(_corto(horas.first), elegida: i == _dia, alTocar: () => setState(() => _dia = i)),
                      ),
                  ],
                ),
              ),
              LayoutBuilder(
                builder: (context, c) {
                  final porFila = (c.maxWidth / MediaQuery.textScalerOf(context).scale(84)).floor().clamp(2, 6);
                  final ancho = (c.maxWidth - 8 * (porFila - 1)) / porFila;
                  return Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final h in dias[_dia.clamp(0, dias.length - 1)])
                        SizedBox(
                          width: ancho,
                          child: _Hora(hora(h), elegida: h == _hora, alTocar: () => setState(() => _hora = h)),
                        ),
                    ],
                  );
                },
              ),
            ],
          ],
        ),
      );
    },
  );
}

class _Hora extends StatelessWidget {
  const _Hora(this.texto, {required this.elegida, required this.alTocar});

  final String texto;
  final bool elegida;
  final VoidCallback alTocar;

  @override
  Widget build(BuildContext context) => Pulsable(
    alTocar: alTocar,
    elegido: elegida,
    construir: (context, pulsado) => Container(
      constraints: const BoxConstraints(minHeight: 48),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: elegida ? Colores.mora : (pulsado ? Colores.panel : Colores.blanco),
        borderRadius: Radios.campo,
        border: Border.all(width: 1.5, color: elegida ? Colores.mora : Colores.borde),
      ),
      child: Text(texto, style: Letra.asap(16, peso: 600, alto: 1.2, color: elegida ? Colores.blanco : Colores.tinta, cifras: true)),
    ),
  );
}

class HojaMetodo extends StatelessWidget {
  const HojaMetodo(this.actual, {super.key, required this.retiro, required this.enPuerta});

  final MetodoPago actual;
  final bool retiro;
  final bool enPuerta;

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: '¿Cómo pagas?',
    child: Pila(
      hueco: 10,
      children: [
        for (final m in MetodoPago.values)
          Opcion(
            icono: m.icono,
            nombre: m.nombre,
            detalle: switch (m) {
              MetodoPago.efectivo => enPuerta ? 'No disponible si lo dejan en la puerta' : (retiro ? 'Pagas al retirar' : 'Pagas al recibir'),
              MetodoPago.tarjeta => 'Crédito o débito',
              MetodoPago.transferencia => 'Bancaria, con comprobante',
            },
            elegida: m == actual,
            alElegir: m == MetodoPago.efectivo && enPuerta ? null : () => Navigator.pop(context, m),
          ),
      ],
    ),
  );
}

/// Un texto libre, como la nota para la cocina.
class HojaTexto extends StatefulWidget {
  const HojaTexto({super.key, required this.titulo, required this.etiqueta, required this.ejemplo, required this.actual, required this.maximo});

  final String titulo;
  final String etiqueta;
  final String ejemplo;
  final String actual;
  final int maximo;

  @override
  State<HojaTexto> createState() => _HojaTextoState();
}

class _HojaTextoState extends State<HojaTexto> {
  late final _texto = TextEditingController(text: widget.actual);
  final _foco = FocusNode();

  @override
  void initState() {
    super.initState();
    _foco.requestFocus();
  }

  @override
  void dispose() {
    _texto.dispose();
    _foco.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: widget.titulo,
    pie: [Boton('Listo', alTocar: () => Navigator.pop(context, _texto.text.trim()))],
    child: Campo(
      widget.etiqueta,
      control: _texto,
      foco: _foco,
      ejemplo: widget.ejemplo,
      lineas: 3,
      maximo: widget.maximo,
      mayusculas: TextCapitalization.sentences,
    ),
  );
}

/// Escribir un código, o tocar uno de los que ya se pueden usar aquí.
class HojaCupon extends StatefulWidget {
  const HojaCupon(this.api, this.restaurante, {super.key, required this.aplicar});

  final Api api;
  final String restaurante;

  /// Devuelve por qué no sirve, o nulo si quedó puesto.
  final Future<String?> Function(String codigo) aplicar;

  @override
  State<HojaCupon> createState() => _HojaCuponState();
}

class _HojaCuponState extends State<HojaCupon> {
  final _codigo = TextEditingController();
  List<Cupon> _suyos = const [];
  String? _error;
  bool _probando = false;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  @override
  void dispose() {
    _codigo.dispose();
    super.dispose();
  }

  Future<void> _cargar() async {
    try {
      final todos = Cupon.de(await widget.api.get('/coupons/available'));
      if (mounted) {
        setState(
          () => _suyos = [
            for (final c in todos)
              if (c.hoy && !c.agotado && (c.restaurante == null || c.restaurante == widget.restaurante)) c,
          ],
        );
      }
    } on ErrorApi catch (e) {
      debugPrint('Sin la lista de cupones: ${e.estado}'); // el código se puede escribir
    }
  }

  Future<void> _aplicar(String codigo) async {
    if (_probando) return;
    if (codigo.trim().isEmpty) return setState(() => _error = 'Escribe el código del cupón');
    setState(() {
      _probando = true;
      _error = null;
    });
    final motivo = await widget.aplicar(codigo);
    if (!mounted) return;
    if (motivo == null) return Navigator.pop(context);
    setState(() {
      _codigo.text = codigo.toUpperCase();
      _error = motivo;
      _probando = false;
    });
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: 'Usar un cupón',
    pie: [Boton('Aplicar', alTocar: () => _aplicar(_codigo.text), ocupado: _probando ? 'Revisando...' : null)],
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Campo(
          'Código',
          control: _codigo,
          ejemplo: 'Tu código',
          mayusculas: TextCapitalization.characters,
          siguiente: false,
          alEnviar: () => _aplicar(_codigo.text),
          error: _error,
        ),
        if (_suyos.isNotEmpty) ...[
          Text('Puedes usar aquí', style: Letra.subtitulo),
          for (final c in _suyos)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: TalonCupon(c, detalles: [?c.compraMinima], accion: ('Aplicar', () => _aplicar(c.codigo))),
            ),
        ],
      ],
    ),
  );
}
