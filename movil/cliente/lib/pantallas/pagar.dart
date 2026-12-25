import 'dart:async';
import 'dart:convert';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/cotizador.dart';
import '../datos/menu.dart';
import '../datos/pedido.dart';
import '../datos/tienda.dart';
import '../piezas/cobro.dart';
import '../piezas/platos_pedido.dart';
import 'opciones_pago.dart';
import 'pago_tarjeta.dart';
import 'pedido.dart';
import 'promociones.dart';

/// Todo en una página, con lo habitual ya elegido: cada línea se toca solo si hay que cambiarla.
class PantallaPagar extends StatefulWidget {
  const PantallaPagar({super.key});

  @override
  State<PantallaPagar> createState() => _PantallaPagarState();
}

class _PantallaPagarState extends State<PantallaPagar> {
  late final _tienda = Tienda.de(context);
  late final _carrito = _tienda.carrito;
  late final _cotizador = Cotizador(_tienda.api, _carrito);
  final _arriba = ScrollController();

  bool _retiro = false;
  List<Direccion>? _guardadas;
  bool _sinDirecciones = false;
  Direccion? _direccion;
  var _forma = FormaEntrega.mano;
  String _instrucciones = '';

  /// La hora que dio el servidor, tal cual. Nula: lo antes posible.
  String? _programado;
  double _propina = 0;
  var _metodo = MetodoPago.efectivo;
  Cupon? _cupon;
  String _nota = '';

  bool _enviando = false;
  String? _error;
  String? _porAplicar;

  Timer? _espera;

  @override
  void initState() {
    super.initState();
    _porAplicar = _tienda.cupon;
    _cotizador.addListener(_alCotizar);
    _cotizar();
    _buscarDirecciones();
    // Quien crea su cuenta para terminar su primera compra llega aquí directo
    if (_porAplicar == null) _espera = Timer(const Duration(seconds: 1), _bienvenida);
  }

  Future<void> _bienvenida() async {
    final codigo = await ofrecerBienvenida(context, _tienda, restaurante: _carrito.restaurante?.id);
    if (codigo == null || !mounted) return;
    final motivo = await _validar(codigo);
    if (motivo != null) avisar(motivo);
  }

  @override
  void dispose() {
    _espera?.cancel();
    _cotizador.dispose();
    _arriba.dispose();
    super.dispose();
  }

  void _cotizar() => _cotizador.con({
    'fulfillment': _retiro ? 'pickup' : 'delivery',
    'tip': _retiro ? 0 : _propina,
    'scheduled_for': ?_programado,
    if (_cupon != null) 'couponId': _cupon!.id,
  });

  /// El cupón elegido en Promociones se pone solo, en cuanto se sabe el subtotal.
  void _alCotizar() {
    final codigo = _porAplicar;
    if (codigo == null || _cotizador.actual == null) return;
    _porAplicar = _tienda.cupon = null;
    unawaited(_validar(codigo).then((motivo) => motivo == null ? null : avisar(motivo)));
  }

  Future<void> _buscarDirecciones() async {
    try {
      final lista = Direccion.lista(await _tienda.api.get('/addresses'));
      if (!mounted) return;
      setState(() {
        _guardadas = lista;
        _direccion ??= lista.where((d) => d.principal).firstOrNull;
      });
    } on ErrorApi catch (e) {
      debugPrint('Sin direcciones guardadas: ${e.estado}'); // se puede escribir una; al tocar se vuelve a pedir
      if (mounted) setState(() => _sinDirecciones = true);
    }
  }

  void _elegir(VoidCallback cambio) {
    setState(() {
      cambio();
      _error = null;
    });
    _cotizar();
  }

  Future<void> _cambiarDireccion() async {
    if (_guardadas == null) {
      await _buscarDirecciones();
      if (!mounted || _direccion != null) return; // era la principal: ya quedó puesta
    }
    final d = await elegirDireccion(context, _guardadas ?? const [], _direccion);
    if (d == null || !mounted) return;
    setState(() {
      _direccion = d;
      _error = null;
    });
  }

  Future<void> _cambiarForma() async {
    final r = await abrirHoja<(FormaEntrega, String)>(context, (_) => HojaForma(_forma, _instrucciones, enEfectivo: _metodo == MetodoPago.efectivo));
    if (r == null || !mounted) return;
    setState(() {
      _forma = r.$1;
      _instrucciones = r.$2;
      // En la puerta no hay a quién cobrar en efectivo
      if (_forma == FormaEntrega.puerta && _metodo == MetodoPago.efectivo) _metodo = MetodoPago.tarjeta;
    });
  }

  Future<void> _cambiarHora() async {
    final c = _cotizador.actual;
    final r = await abrirHoja<({String? hora})>(
      context,
      (_) => HojaCuando(
        _carrito.restaurante!.id,
        _programado,
        retiro: _retiro,
        minutos: c?.minutos ?? 0,
        motivo: _programado == null && (c?.faltaHora ?? false) ? c!.motivo : null,
      ),
    );
    if (r != null && mounted) _elegir(() => _programado = r.hora);
  }

  Future<void> _cambiarMetodo() async {
    final m = await abrirHoja<MetodoPago>(context, (_) => HojaMetodo(_metodo, retiro: _retiro, enPuerta: !_retiro && _forma == FormaEntrega.puerta));
    if (m != null && mounted) setState(() => _metodo = m);
  }

  Future<void> _cambiarNota() async {
    final n = await abrirHoja<String>(
      context,
      (_) => HojaTexto(
        titulo: 'Nota para el restaurante',
        etiqueta: '¿Algo que deba saber la cocina?',
        ejemplo: 'Sin cebolla, sin picante',
        actual: _nota,
        maximo: 500,
      ),
    );
    if (n != null && mounted) setState(() => _nota = n);
  }

  /// Devuelve por qué no sirve, o nulo si quedó puesto.
  Future<String?> _validar(String codigo) async {
    try {
      final d = await _tienda.api.post('/coupons/validate', {
        'code': codigo.trim().toUpperCase(),
        'subtotal': _cotizador.actual?.subtotal ?? _carrito.subtotal,
        'restaurant_id': _carrito.restaurante?.id,
        'fulfillment': _retiro ? 'pickup' : 'delivery',
      });
      if (mounted) _elegir(() => _cupon = Cupon((d['coupon'] as Map).cast()));
      return null;
    } on ErrorApi catch (e) {
      return mensajeDe(e, 'Este cupón no se puede usar');
    }
  }

  Future<void> _cambiarCupon() async {
    if (_cupon != null) {
      if (await preguntar(context, '¿Quitar el cupón ${_cupon!.codigo}?', confirmar: 'Quitarlo', cancelar: 'Dejarlo') && mounted) _elegir(() => _cupon = null);
      return;
    }
    await abrirHoja<void>(context, (_) => HojaCupon(_tienda.api, _carrito.restaurante!.id, aplicar: _validar));
  }

  Future<Datos> _crearPedido() async {
    final c = _cotizador.actual;
    // No se pudo saber el total, por ejemplo porque se agotó un plato: el motivo ya está en la pantalla del pedido
    if (c == null) throw ErrorApi(409, mensajeDe(_cotizador.error ?? '', 'No pudimos calcular el total. Inténtalo de nuevo.'));
    final contenido = {
      'items': _carrito.pedido,
      'fulfillment': _retiro ? 'pickup' : 'delivery',
      if (!_retiro) ...{'delivery_address': _direccion!.datos, 'delivery_option': _forma.valor, 'delivery_instructions': _instrucciones, 'tip': _propina},
      'scheduled_for': ?_programado,
      'payment_method': _metodo.valor,
      'special_instructions': _nota,
      'couponId': ?c.cupon,
    };
    final identificador = _carrito.identificadorDe(jsonEncode(contenido));
    try {
      // El total que está en pantalla: si ya no es ese, el servidor no crea el pedido y lo avisa
      final d = await _tienda.api.post('/orders', {...contenido, 'request_id': identificador, 'expected_total': c.total});
      return (d['order'] as Map).cast();
    } on ErrorApi catch (e) {
      // Cambió un precio o se agotó algo: cuando se diga por qué, el total ya será el nuevo
      if (e.estado == 400 || e.estado == 409) await _cotizador.ahoraMismo();
      if (e is SinConexion || e.estado >= 502) {
        unawaited(_tienda.pedidos?.cargar());
        throw ErrorApi(e.estado, 'Se cortó la conexión y no sabemos si tu pedido quedó hecho. Inténtalo otra vez: no se hará dos veces.');
      }
      rethrow;
    }
  }

  /// Una vez creado, el pedido sigue en su propia página: así nunca se crea dos veces.
  void _irAlPedido(String id, {String? aviso}) {
    _tienda.pestana.value = 1;
    unawaited(
      Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute<void>(builder: (_) => PantallaPedido(id, aviso: aviso, recien: true)), (r) => r.isFirst),
    );
    _carrito.vaciar();
    unawaited(_tienda.pedidos?.cargar());
  }

  Future<void> _confirmar() async {
    if (_enviando) return;
    if (!_retiro && _direccion == null) return _cambiarDireccion();
    if (_metodo == MetodoPago.tarjeta) return _pagarConTarjeta();
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      final id = '${(await _crearPedido())['id']}';
      if (_metodo == MetodoPago.efectivo) {
        try {
          await _tienda.api.post('/payments', {'order_id': id, 'payment_method': 'cash'});
        } on ErrorApi catch (e) {
          // El pedido ya existe: si solo falla el registro del cobro, se paga igual al recibirlo
          debugPrint('No se registró el cobro en efectivo: ${e.estado}');
        }
      }
      if (mounted) _irAlPedido(id);
    } on ErrorApi catch (e) {
      if (mounted) _noSePudo(e);
    }
  }

  void _noSePudo(ErrorApi e) {
    setState(() {
      // Si ya no se puede pedir, el motivo y cómo arreglarlo salen solos en los avisos del cobro
      _error = _cotizador.actual?.sePuede ?? false ? mensajeDe(e, 'No se pudo hacer el pedido. Inténtalo de nuevo.') : null;
      _enviando = false;
    });
    if (_arriba.hasClients) unawaited(_arriba.animateTo(0, duration: const Duration(milliseconds: 200), curve: Movimiento.curva));
  }

  Future<void> _pagarConTarjeta() async {
    String? id;
    String? aviso;
    ErrorApi? sinPedido;
    var total = _cotizador.actual!.total;
    await irA<bool>(
      context,
      PantallaPagoTarjeta(
        monto: () => total = _cotizador.actual?.total ?? total,
        alPagar: (tarjeta) async {
          final String hecho;
          try {
            hecho = '${(await _crearPedido())['id']}';
          } on ErrorApi catch (e) {
            // Con el total nuevo se puede seguir aquí mismo; si ya no se puede pedir, se arregla en el pedido
            if (_cotizador.actual?.sePuede ?? false) rethrow;
            sinPedido = e;
            return false;
          }
          id = hecho;
          try {
            await _tienda.api.post('/payments', {'order_id': hecho, 'payment_method': 'card', ...tarjeta});
            return true;
          } on ErrorApi catch (e) {
            aviso = e is SinConexion || e.estado >= 502
                ? 'Se cortó la conexión durante el pago. Tu pedido está guardado: aquí verás si se cobró.'
                : '${mensajeDe(e, 'No se pudo procesar el pago').replaceFirst(RegExp(r'\.$'), '')}. Tu pedido está guardado: puedes intentar el pago de nuevo aquí.';
            return false;
          }
        },
      ),
    );
    if (!mounted) return;
    if (id != null) return _irAlPedido(id!, aviso: aviso);
    if (sinPedido != null) _noSePudo(sinPedido!);
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_enviando,
    child: Scaffold(
      body: ListenableBuilder(
        listenable: Listenable.merge([_cotizador, _carrito]),
        builder: (context, _) {
          final c = _cotizador.actual;
          final r = _carrito.restaurante;
          if (r == null) {
            return Column(
              children: [
                const BarraArriba(titulo: 'Tu pedido', volver: true),
                Expanded(
                  child: Vacio(
                    icono: Trazo.bolsa,
                    titulo: 'No hay nada en tu carrito',
                    texto: 'Agrega algún plato para poder pagar.',
                    salida: Boton('Volver', ancho: false, alTocar: () => Navigator.pop(context)),
                  ),
                ),
              ],
            );
          }
          final listo = c != null && c.sePuede && !_cotizador.calculando;
          return Column(
            children: [
              BarraArriba(titulo: 'Tu pedido', volver: true, alVolver: _enviando ? () {} : null),
              Expanded(
                child: AbsorbPointer(
                  absorbing: _enviando,
                  child: ListView(
                    controller: _arriba,
                    padding: const EdgeInsets.only(bottom: 28),
                    children: [
                      if (_error != null) Padding(padding: const EdgeInsets.fromLTRB(margen, 16, margen, 0), child: Mensaje(_error!)),
                      AvisosCobro(_cotizador, _carrito, alProgramar: _programado == null ? _cambiarHora : null),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(margen, 16, margen, 0),
                        child: _DosOpciones(
                          retiro: _retiro,
                          alCambiar: (v) => _elegir(() {
                            _retiro = v;
                            // Al retirar se puede elegir efectivo, que en la puerta no va
                            if (v) _forma = FormaEntrega.mano;
                          }),
                        ),
                      ),
                      const SizedBox(height: 16),
                      Renglones([
                        if (_retiro)
                          Padding(
                            padding: const EdgeInsets.fromLTRB(margen, 14, margen, 14),
                            child: Dato(Trazo.tienda, 'Retiras en ${c == null || c.local.isEmpty ? r.nombre : c.local}. Te pedirán el PIN de tu pedido.'),
                          )
                        else ...[
                          RenglonPago(
                            icono: Trazo.ubicacion,
                            nombre: 'Dirección',
                            valor: _direccion?.calle ?? (_guardadas == null && !_sinDirecciones ? 'Buscando tus direcciones...' : '¿A dónde te lo llevamos?'),
                            detalle: _direccion == null ? null : [_direccion!.ciudad, if (_direccion!.referencia.isNotEmpty) _direccion!.referencia].join(', '),
                            pide: _direccion == null && (_guardadas != null || _sinDirecciones),
                            alTocar: _cambiarDireccion,
                          ),
                          RenglonPago(
                            icono: _forma.icono,
                            nombre: 'Cómo te lo entregamos',
                            valor: _forma.nombre,
                            detalle: _instrucciones.isEmpty ? _forma.detalle : _instrucciones,
                            alTocar: _cambiarForma,
                          ),
                        ],
                        RenglonPago(
                          icono: _programado == null ? Trazo.reloj : Trazo.calendario,
                          nombre: 'Cuándo',
                          valor: _programado == null ? 'Lo antes posible' : mayuscula(diaYHora(_programado)),
                          detalle: _programado != null || c == null || !c.sePuede ? null : 'Unos ${c.minutos} minutos',
                          alTocar: _cambiarHora,
                        ),
                      ]),
                      if (!_retiro) ...[
                        const _Titulo('Propina para el repartidor', detalle: 'Es toda para quien te lo lleva.'),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: margen),
                          child: SelectorPropina(valor: _propina, alCambiar: (n) => _elegir(() => _propina = n)),
                        ),
                      ],
                      const _Titulo('Pago'),
                      Renglones([
                        RenglonPago(
                          icono: _metodo.icono,
                          nombre: 'Cómo pagas',
                          valor: _metodo.nombre,
                          detalle: switch (_metodo) {
                            MetodoPago.efectivo => _retiro ? 'Pagas al retirar' : 'Pagas al recibir',
                            MetodoPago.tarjeta => 'Escribes los datos en el paso siguiente',
                            MetodoPago.transferencia => 'Te damos los datos en el paso siguiente',
                          },
                          alTocar: _cambiarMetodo,
                        ),
                        RenglonPago(
                          icono: Trazo.cupon,
                          nombre: 'Cupón',
                          valor: _cupon?.codigo ?? 'Agregar un cupón',
                          detalle: _cupon == null || c == null || c.cupon == null ? null : (c.envioGratis ? 'Envío gratis' : 'Ahorras ${dinero(c.descuento)}'),
                          alTocar: _cambiarCupon,
                        ),
                        RenglonPago(
                          icono: Trazo.nota,
                          nombre: 'Nota para el restaurante',
                          valor: _nota.isEmpty ? 'Agregar una nota' : _nota,
                          alTocar: _cambiarNota,
                        ),
                      ]),
                      if (c?.errorCupon != null)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(margen, 12, margen, 0),
                          child: Mensaje('${c!.errorCupon}. No se aplicará.', tono: Tono.pide),
                        ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(margen, 24, margen, 0),
                        child: Comanda(
                          child: Pila(
                            children: [
                              Semantics(header: true, child: Text(r.nombre, style: Letra.sansita(21))),
                              PlatosDeCarrito(_carrito.lineas),
                              const LineaDeCorte(),
                              ResumenCobro(_cotizador, retiro: _retiro),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              PieFijo(
                child: Boton(
                  c == null ? 'Confirmar pedido' : '${_metodo == MetodoPago.efectivo ? 'Confirmar pedido' : 'Continuar al pago'}, ${dinero(c.total)}',
                  grande: true,
                  alTocar: listo ? _confirmar : null,
                  ocupado: _enviando ? 'Enviando tu pedido...' : null,
                ),
              ),
            ],
          );
        },
      ),
    ),
  );
}

class _Titulo extends StatelessWidget {
  const _Titulo(this.texto, {this.detalle});

  final String texto;
  final String? detalle;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(margen, 26, margen, 10),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(header: true, child: Text(texto, style: Letra.subtitulo)),
        if (detalle != null) Text(detalle!, style: Letra.gris),
      ],
    ),
  );
}

/// A domicilio o retiro, una al lado de la otra.
class _DosOpciones extends StatelessWidget {
  const _DosOpciones({required this.retiro, required this.alCambiar});

  final bool retiro;
  final ValueChanged<bool> alCambiar;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(4),
    decoration: const BoxDecoration(color: Colores.desactivado, borderRadius: Radios.boton),
    child: Row(
      children: [
        for (final (valor, icono, nombre) in const [(false, Trazo.moto, 'A domicilio'), (true, Trazo.tienda, 'Lo retiro')])
          Expanded(
            child: Pulsable(
              alTocar: () => alCambiar(valor),
              elegido: retiro == valor,
              construir: (context, pulsado) => AnimatedContainer(
                duration: Movimiento.de(context, 160),
                constraints: const BoxConstraints(minHeight: 50),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
                decoration: BoxDecoration(
                  color: retiro == valor ? Colores.blanco : null,
                  borderRadius: Radios.campo,
                  boxShadow: retiro == valor ? const [BoxShadow(color: Color(0x1F2A0F1B), blurRadius: 4, offset: Offset(0, 1))] : null,
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icono(icono, color: retiro == valor ? Colores.mora : Colores.gris, tamano: 22),
                    const SizedBox(width: 8),
                    Flexible(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(nombre, style: Letra.asap(16, peso: 600, alto: 1.2, color: retiro == valor ? Colores.mora : Colores.gris)),
                      ),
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
