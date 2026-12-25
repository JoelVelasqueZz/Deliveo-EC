import 'package:flutter/material.dart';

import '../datos/api.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/campo.dart';
import '../diseno/estilo.dart';
import '../diseno/hoja.dart';
import '../diseno/piezas.dart';
import '../diseno/trazos.dart';
import 'cuenta.dart';

class Direccion {
  Direccion(Datos d)
    : id = '${d['id'] ?? ''}',
      calle = '${d['street'] ?? ''}',
      ciudad = '${d['city'] ?? ''}',
      postal = '${d['postal_code'] ?? ''}',
      referencia = '${d['reference'] ?? ''}',
      principal = d['is_default'] == true;

  final String id;
  final String calle;
  final String ciudad;
  final String postal;
  final String referencia;
  final bool principal;

  Datos get datos => {'street': calle, 'city': ciudad, 'postal_code': postal, 'reference': referencia};

  static List<Direccion> lista(Datos d) => [for (final a in (d['addresses'] as List? ?? const [])) Direccion((a as Map).cast())];
}

class PantallaDirecciones extends StatelessWidget {
  const PantallaDirecciones({super.key});

  @override
  Widget build(BuildContext context) => PantallaGuardados<Direccion>(
    titulo: 'Direcciones',
    icono: Trazo.ubicacion,
    vacio: ('Sin direcciones', 'Guarda una para no escribirla en cada pedido.'),
    ruta: '/addresses',
    leer: Direccion.lista,
    nuevo: 'Nueva dirección',
    formulario: HojaDireccion.new,
    ficha: (d, acciones) => FichaGuardada(
      icono: Trazo.ubicacion,
      titulo: d.calle,
      lineas: ['${d.ciudad}${d.postal.isEmpty ? '' : ', ${d.postal}'}', if (d.referencia.isNotEmpty) d.referencia],
      principal: d.principal,
      acciones: [
        if (!d.principal)
          Flexible(
            child: Boton('Hacer principal', ancho: false, tipo: TipoBoton.fantasma, alTocar: () => acciones.principal(d.id, 'Dirección principal cambiada')),
          ),
        BotonIcono(Trazo.editar, nombre: 'Editar ${d.calle}', color: Colores.gris, alTocar: acciones.editar),
        BotonIcono(
          Trazo.borrar,
          nombre: 'Eliminar ${d.calle}',
          color: Colores.gris,
          alTocar: () => acciones.eliminar(d.id, '¿Eliminar esta dirección?', 'Dirección eliminada'),
        ),
      ],
    ),
  );
}

/// Los campos de una dirección. Los usan la cuenta y el pago.
class CamposDireccion {
  CamposDireccion([Direccion? d])
    : calle = TextEditingController(text: d?.calle),
      ciudad = TextEditingController(text: d?.ciudad),
      postal = TextEditingController(text: d?.postal),
      referencia = TextEditingController(text: d?.referencia);

  final TextEditingController calle;
  final TextEditingController ciudad;
  final TextEditingController postal;
  final TextEditingController referencia;
  String? faltaCalle;
  String? faltaCiudad;

  bool get completa => calle.text.trim().isNotEmpty && ciudad.text.trim().isNotEmpty;

  /// Marca lo que falta. Devuelve si está todo.
  bool revisar() {
    faltaCalle = calle.text.trim().isEmpty ? 'Escribe la calle y el número' : null;
    faltaCiudad = ciudad.text.trim().isEmpty ? 'Escribe la ciudad' : null;
    return completa;
  }

  Datos get datos => {'street': calle.text.trim(), 'city': ciudad.text.trim(), 'postal_code': postal.text.trim(), 'reference': referencia.text.trim()};

  List<Widget> dibujar({VoidCallback? alEnviar, ValueChanged<String>? alCambiar}) => [
    Campo(
      'Calle y número',
      control: calle,
      error: faltaCalle,
      ejemplo: 'Av. Principal 123',
      mayusculas: TextCapitalization.sentences,
      sugerencias: const [AutofillHints.fullStreetAddress],
      alCambiar: alCambiar,
    ),
    Campo(
      'Ciudad',
      control: ciudad,
      error: faltaCiudad,
      ejemplo: 'Quito',
      mayusculas: TextCapitalization.words,
      sugerencias: const [AutofillHints.addressCity],
      alCambiar: alCambiar,
    ),
    Campo(
      'Referencia',
      opcional: true,
      control: referencia,
      ejemplo: 'Edificio azul, cerca del parque',
      mayusculas: TextCapitalization.sentences,
      alCambiar: alCambiar,
    ),
    Campo(
      'Código postal',
      opcional: true,
      control: postal,
      ejemplo: '170150',
      teclado: TextInputType.number,
      sugerencias: const [AutofillHints.postalCode],
      siguiente: false,
      alEnviar: alEnviar,
      alCambiar: alCambiar,
    ),
  ];

  void cerrar() {
    for (final c in [calle, ciudad, postal, referencia]) {
      c.dispose();
    }
  }
}

class HojaDireccion extends StatefulWidget {
  const HojaDireccion(this.actual, {super.key});

  final Direccion? actual;

  @override
  State<HojaDireccion> createState() => _HojaDireccionState();
}

class _HojaDireccionState extends State<HojaDireccion> {
  late final _campos = CamposDireccion(widget.actual);
  late bool _principal = widget.actual?.principal ?? false;
  String? _error;
  bool _guardando = false;

  @override
  void dispose() {
    _campos.cerrar();
    super.dispose();
  }

  Future<void> _guardar() async {
    if (_guardando || !_campos.revisar()) return setState(() {});
    setState(() {
      _guardando = true;
      _error = null;
    });
    final api = Servicios.de(context).api;
    final cuerpo = {..._campos.datos, 'is_default': _principal};
    try {
      final actual = widget.actual;
      await (actual == null ? api.post('/addresses', cuerpo) : api.patch('/addresses/${actual.id}', cuerpo));
      avisar(actual == null ? 'Dirección guardada' : 'Dirección actualizada', TipoAviso.bien);
      if (mounted) Navigator.pop(context, true);
    } on ErrorApi catch (error) {
      if (mounted) {
        setState(() {
          _error = mensajeDe(error, 'No se pudo guardar la dirección');
          _guardando = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: widget.actual == null ? 'Nueva dirección' : 'Editar dirección',
    ocupada: _guardando,
    pie: [Boton('Guardar', alTocar: _guardar, ocupado: _guardando ? 'Guardando...' : null)],
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 16), child: Mensaje(_error!)),
        ..._campos.dibujar(alEnviar: _guardar),
        if (!(widget.actual?.principal ?? false))
          Casilla('Usar como dirección principal', marcada: _principal, alCambiar: (v) => setState(() => _principal = v)),
      ],
    ),
  );
}
