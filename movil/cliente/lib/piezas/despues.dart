import 'dart:async';

import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/pedido.dart';
import '../datos/tienda.dart';
import '../pantallas/pago_tarjeta.dart';
import '../pantallas/promociones.dart';
import 'cobro.dart';
import 'estrellas.dart';
import 'imagen_privada.dart';

/// Calificar, una sola vez. Se empieza con una estrella; lo demás es opcional y se abre después.
class Calificar extends StatelessWidget {
  const Calificar(this.pedido, {super.key, required this.alGuardar});

  final Pedido pedido;
  final Future<void> Function() alGuardar;

  @override
  Widget build(BuildContext context) {
    final p = pedido;
    final resena = p.resena;
    return Caja(
      child: resena != null
          ? Pila(
              children: [
                Semantics(header: true, child: Text('Tu reseña', style: Letra.subtitulo)),
                FichaResena(resena, restaurante: p.restauranteNombre),
              ],
            )
          : Column(
              children: [
                Semantics(header: true, child: Text('¿Cómo estuvo tu pedido?', style: Letra.sansita(22))),
                const SizedBox(height: 6),
                FittedBox(
                  child: ElegirEstrellas(
                    nombre: p.restauranteNombre,
                    valor: 0,
                    tamano: 42,
                    alCambiar: (n) => unawaited(abrirHoja<void>(context, (_) => _HojaResena(p, n, alGuardar: alGuardar))),
                  ),
                ),
              ],
            ),
    );
  }
}

class _HojaResena extends StatefulWidget {
  const _HojaResena(this.pedido, this.estrellas, {required this.alGuardar});

  final Pedido pedido;
  final int estrellas;
  final Future<void> Function() alGuardar;

  @override
  State<_HojaResena> createState() => _HojaResenaState();
}

class _HojaResenaState extends State<_HojaResena> {
  late int _local = widget.estrellas;
  int _reparto = 0;
  final _platos = <String, int>{};
  final _comentario = TextEditingController();
  String? _error;
  bool _guardando = false;

  @override
  void dispose() {
    _comentario.dispose();
    super.dispose();
  }

  Future<void> _publicar() async {
    setState(() {
      _guardando = true;
      _error = null;
    });
    final comentario = _comentario.text.trim();
    try {
      await Tienda.de(context).api.post('/orders/${widget.pedido.id}/review', {
        'restaurant_rating': _local,
        'courier_rating': _reparto == 0 ? null : _reparto,
        'comment': comentario.isEmpty ? null : comentario,
        'products': [
          for (final MapEntry(:key, :value) in _platos.entries) {'product_id': key, 'rating': value},
        ],
      });
      avisar('Gracias por contarnos', TipoAviso.bien);
      await widget.alGuardar();
      if (mounted) {
        setState(() => _guardando = false);
        WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? Navigator.pop(context) : null);
      }
    } on ErrorApi catch (e) {
      if (mounted) {
        setState(() {
          _error = mensajeDe(e, 'No se pudo guardar tu reseña');
          _guardando = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.pedido;
    final platos = {
      for (final x in p.platos!)
        if (x.id != null) x.id!: x.nombre,
    };
    Widget nota(String nombre, int valor, ValueChanged<int> alCambiar) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(nombre, style: Letra.fuerte),
        Transform.translate(
          offset: const Offset(-7, 0),
          child: FittedBox(
            child: ElegirEstrellas(nombre: nombre, valor: valor, alCambiar: (n) => setState(() => alCambiar(n))),
          ),
        ),
      ],
    );
    return Hoja(
      titulo: '¿Cómo estuvo tu pedido?',
      ocupada: _guardando,
      pie: [Boton('Publicar', alTocar: _publicar, ocupado: _guardando ? 'Guardando...' : null)],
      child: Pila(
        hueco: 8,
        children: [
          if (_error != null) Mensaje(_error!),
          nota(p.restauranteNombre, _local, (n) => _local = n),
          if (p.repartidor.isNotEmpty) nota('${p.repartidor}, tu repartidor', _reparto, (n) => _reparto = n),
          for (final MapEntry(key: id, value: nombre) in platos.entries) nota(nombre, _platos[id] ?? 0, (n) => _platos[id] = n),
          const SizedBox(height: 4),
          Campo(
            'Comentario',
            control: _comentario,
            opcional: true,
            lineas: 3,
            maximo: 500,
            mayusculas: TextCapitalization.sentences,
            pista: 'Se publica con tu nombre y la inicial de tu apellido. La nota del repartidor solo la ve esa persona.',
          ),
        ],
      ),
    );
  }
}

/// Propina con tarjeta después de la entrega: una por pedido, y solo si no se dejó al pagar.
class DejarPropina extends StatefulWidget {
  const DejarPropina(this.pedido, {super.key, required this.alPagar});

  final Pedido pedido;
  final Future<void> Function() alPagar;

  @override
  State<DejarPropina> createState() => _DejarPropinaState();
}

class _DejarPropinaState extends State<DejarPropina> {
  double _monto = 0;

  String get _quien => widget.pedido.repartidor.isEmpty ? 'el repartidor' : widget.pedido.repartidor;

  Future<void> _pagar() async {
    final api = Tienda.de(context).api;
    final pagada = await irA<bool>(
      context,
      PantallaPagoTarjeta(
        titulo: 'Propina para $_quien',
        monto: () => _monto,
        alPagar: (tarjeta) async {
          await api.post('/payments/tip', {'order_id': widget.pedido.id, 'amount': _monto, ...tarjeta});
          return true;
        },
      ),
    );
    if (pagada ?? false) avisar('Gracias. Tu propina de ${dinero(_monto)} es toda para $_quien.', TipoAviso.bien);
    await widget.alPagar();
  }

  @override
  Widget build(BuildContext context) => Caja(
    child: Pila(
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(header: true, child: Text('¿Quieres dejar propina?', style: Letra.subtitulo)),
            Text('Es toda para $_quien. Puedes dejarla hasta ${Pedido.diasParaPropina} días después, con tarjeta.', style: Letra.gris),
          ],
        ),
        SelectorPropina(valor: _monto, conCero: false, alCambiar: (n) => setState(() => _monto = n)),
        if (_monto > 0) Boton('Dejar ${dinero(_monto)}', alTocar: _pagar),
      ],
    ),
  );
}

/// "Faltó algo o vino mal": contarlo y ver en qué quedó.
class VerReclamo extends StatelessWidget {
  const VerReclamo(this.pedido, {super.key, required this.alCambiar});

  final Pedido pedido;
  final Future<void> Function() alCambiar;

  void _abrir(BuildContext context) => unawaited(abrirHoja<void>(context, (_) => _HojaReclamo(pedido, alCambiar: alCambiar)));

  /// "mañana a las 14:00" o "el domingo, 27 de diciembre a las 14:00".
  static String _hasta(Object? fecha) => '${dia(fecha).contains(',') ? 'el ' : ''}${diaYHora(fecha)}';

  @override
  Widget build(BuildContext context) {
    final r = pedido.reclamo;
    if (r == null) {
      return Caja(
        child: Pila(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Semantics(header: true, child: Text('¿Faltó algo o vino mal?', style: Letra.subtitulo)),
                Text('Cuéntanos hasta ${_hasta(pedido.reclamarHasta)}. Si procede, te compensamos con un cupón.', style: Letra.gris),
              ],
            ),
            Boton('Reportar un problema', tipo: TipoBoton.borde, alTocar: () => _abrir(context)),
          ],
        ),
      );
    }
    final (texto, tono) = r.insignia;
    return Caja(
      child: Pila(
        children: [
          Row(
            children: [
              Expanded(
                child: Semantics(header: true, child: Text('Tu reclamo', style: Letra.subtitulo)),
              ),
              Insignia(texto, tono: tono),
            ],
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(r.problema, style: Letra.fuerte),
              Text(r.descripcion, style: Letra.normal),
              Text(fechaYHora(r.creado), style: Letra.gris),
            ],
          ),
          if (r.conFoto)
            ImagenPrivada(texto: 'Ver la foto', titulo: 'Foto del reclamo', leer: () => Tienda.de(context).api.bajar('/orders/${pedido.id}/issue/photo')),
          if (r.respuesta.isNotEmpty)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Respuesta', style: Letra.fuerte),
                Text(r.respuesta, style: Letra.normal),
              ],
            ),
          if (r.cupon != null)
            Mensaje(
              'Tienes un cupón de ${dinero(r.monto)}: ${r.cupon}. Es solo para ti, hasta el ${fechaCorta(r.hasta)}.',
              tono: Tono.bien,
              icono: Trazo.regalo,
              accion: Boton('Ver mis promociones', ancho: false, tipo: TipoBoton.borde, alTocar: () => irA(context, const PantallaPromociones())),
            ),
          if (r.estado == 'open' && !r.conFoto) Boton('Añadir una foto', icono: Trazo.camara, tipo: TipoBoton.borde, alTocar: () => _abrir(context)),
        ],
      ),
    );
  }
}

class _HojaReclamo extends StatefulWidget {
  const _HojaReclamo(this.pedido, {required this.alCambiar});

  final Pedido pedido;
  final Future<void> Function() alCambiar;

  @override
  State<_HojaReclamo> createState() => _HojaReclamoState();
}

class _HojaReclamoState extends State<_HojaReclamo> {
  String _tipo = problemas.keys.first;
  final _texto = TextEditingController();
  Archivo? _foto;
  bool _revisado = false;
  String? _error;
  bool _enviando = false;

  /// El reclamo ya entró: si solo falló la foto, se reintenta la foto.
  late bool _hecho = widget.pedido.reclamo != null;

  @override
  void dispose() {
    _texto.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    if (!_hecho && _texto.text.trim().isEmpty) return setState(() => _revisado = true);
    setState(() {
      _enviando = true;
      _error = null;
    });
    final api = Tienda.de(context).api;
    final ruta = '/orders/${widget.pedido.id}/issue';
    try {
      if (!_hecho) await api.post(ruta, {'type': _tipo, 'description': _texto.text.trim()});
      _hecho = true;
      final foto = _foto;
      if (foto != null) await api.pedir('PUT', '$ruta/photo', archivo: foto.bytes, tipo: foto.tipo);
      avisar('Lo recibimos. Te avisamos en cuanto lo revisemos.', TipoAviso.bien);
      await widget.alCambiar();
      if (mounted) {
        setState(() => _enviando = false);
        WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? Navigator.pop(context) : null);
      }
    } on ErrorApi catch (e) {
      await widget.alCambiar();
      if (mounted) {
        setState(() {
          _error = mensajeDe(e, _hecho ? 'Recibimos tu reclamo, pero no la foto. Inténtalo de nuevo.' : 'No se pudo enviar. Inténtalo de nuevo.');
          _enviando = false;
        });
      }
    }
  }

  Future<void> _elegirFoto() async {
    final foto = await Archivo.elegir(context);
    if (foto != null && mounted) setState(() => _foto = foto);
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: _hecho ? 'Añadir una foto' : 'Reportar un problema',
    ocupada: _enviando,
    pie: [Boton('Enviar', alTocar: _hecho && _foto == null ? null : _enviar, ocupado: _enviando ? 'Enviando...' : null)],
    child: Pila(
      children: [
        if (_error != null) Mensaje(_error!),
        if (!_hecho) ...[
          Text('¿Qué pasó?', style: Letra.asap(15, peso: 600)),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final MapEntry(:key, :value) in problemas.entries) Ficha(value, elegida: _tipo == key, alTocar: () => setState(() => _tipo = key))],
          ),
          Campo(
            'Cuéntanos',
            control: _texto,
            error: _revisado && _texto.text.trim().isEmpty ? 'Cuéntanos qué pasó' : null,
            lineas: 4,
            maximo: 1000,
            mayusculas: TextCapitalization.sentences,
            ejemplo: 'Faltó la salsa del ceviche',
          ),
        ],
        if (_foto != null)
          ClipRRect(
            borderRadius: Radios.boton,
            child: Image.memory(_foto!.bytes, height: 160, fit: BoxFit.cover, semanticLabel: 'La foto que elegiste'),
          ),
        Boton(_foto == null ? 'Añadir una foto' : 'Cambiar la foto', icono: Trazo.camara, tipo: TipoBoton.borde, alTocar: _elegirFoto),
      ],
    ),
  );
}
