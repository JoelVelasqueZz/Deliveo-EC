import 'dart:async';

import 'package:flutter/material.dart';

import '../datos/api.dart';
import '../datos/direcciones.dart';
import '../datos/formato.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/campo.dart';
import '../diseno/estilo.dart';
import '../diseno/hoja.dart';
import '../diseno/icono.dart';
import '../diseno/marco.dart';
import '../diseno/piezas.dart';
import '../diseno/trazos.dart';
import 'app.dart';
import 'direcciones.dart';
import 'dos_pasos.dart';
import 'servidor.dart';
import 'tarjetas.dart';

/// Una línea de la cuenta que lleva a otra pantalla.
class Renglon extends StatelessWidget {
  const Renglon({super.key, required this.icono, required this.nombre, this.detalle, required this.alTocar, this.peligro = false, this.cuenta = 0});

  final Trazo icono;
  final String nombre;
  final String? detalle;
  final VoidCallback alTocar;
  final bool peligro;
  final int cuenta;

  @override
  Widget build(BuildContext context) {
    final color = peligro ? Colores.rojo : Colores.tinta;
    return Pulsable(
      alTocar: alTocar,
      construir: (context, pulsado) => Container(
        color: pulsado ? Colores.panel : Colores.blanco,
        constraints: const BoxConstraints(minHeight: 64),
        padding: const EdgeInsets.symmetric(horizontal: margen, vertical: 10),
        child: Row(
          children: [
            Icono(icono, color: peligro ? Colores.rojo : Colores.mora, tamano: 24),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(nombre, style: Letra.asap(17, peso: 600, alto: 1.3, color: color)),
                  if (detalle != null) Text(detalle!, style: Letra.asap(15, color: Colores.gris)),
                ],
              ),
            ),
            if (cuenta > 0)
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: Insignia('$cuenta', tono: Tono.activo),
              ),
            if (!peligro) const Icono(Trazo.derecha, color: Colores.gris, tamano: 20),
          ],
        ),
      ),
    );
  }
}

/// Renglones seguidos, separados por una línea.
class Renglones extends StatelessWidget {
  const Renglones(this.renglones, {super.key});

  final List<Widget> renglones;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colores.blanco,
      border: Border.symmetric(horizontal: BorderSide(color: Colores.linea)),
    ),
    child: Column(
      children: [
        for (final (i, r) in renglones.indexed) ...[if (i > 0) const Divider(height: 1, indent: 54, color: Colores.linea), r],
      ],
    ),
  );
}

/// La cuenta: quién eres, tus datos y salir.
class PantallaCuenta extends StatelessWidget {
  const PantallaCuenta({super.key, required this.rol, this.antes = const [], this.volver = true});

  /// Cómo se llama el rol: "Repartidor".
  final String rol;

  /// Lo propio de cada app, encima de lo común.
  final List<Widget> antes;
  final bool volver;

  @override
  Widget build(BuildContext context) {
    final api = Servicios.de(context).api;
    return Scaffold(
      body: Column(
        children: [
          BarraArriba(titulo: 'Tu cuenta', volver: volver),
          Expanded(
            child: ListenableBuilder(
              listenable: api,
              builder: (context, _) {
                final u = api.usuario;
                if (u == null) return const SizedBox.shrink();
                return ListView(
                  padding: const EdgeInsets.only(bottom: 32),
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(margen, 24, margen, 24),
                      child: Row(
                        children: [
                          Inicial(u.nombre, tamano: 56),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(u.nombre, style: tituloDe(context, 23)),
                                const SizedBox(height: 2),
                                Text('$rol${u.desde == null ? '' : ', desde el ${fechaLarga(u.desde)}'}', style: Letra.gris),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (antes.isNotEmpty) ...[Renglones(antes), const SizedBox(height: 20)],
                    Renglones([
                      Renglon(
                        icono: Trazo.persona,
                        nombre: 'Tus datos',
                        detalle: u.telefono.isEmpty ? 'Falta tu teléfono' : u.telefono,
                        alTocar: () => _editar(context, u),
                      ),
                      Renglon(icono: Trazo.ubicacion, nombre: 'Direcciones', alTocar: () => irA(context, const PantallaDirecciones())),
                      Renglon(icono: Trazo.tarjeta, nombre: 'Tarjetas', alTocar: () => irA(context, const PantallaTarjetas())),
                      Renglon(icono: Trazo.escudo, nombre: 'Verificación en dos pasos', alTocar: () => irA(context, const PantallaAjustesDosPasos())),
                      if (Direcciones.servidor != null)
                        Renglon(icono: Trazo.ajustes, nombre: 'Servidor', detalle: Direcciones.servidor, alTocar: () => cambiarServidor(context)),
                    ]),
                    const SizedBox(height: 28),
                    Renglones([Renglon(icono: Trazo.salir, nombre: 'Cerrar sesión', peligro: true, alTocar: () => _salir(context))]),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(margen, 24, margen, 0),
                      child: Text('Proyecto académico. Datos de ejemplo, sin relación con negocios reales.', style: Letra.asap(13, color: Colores.gris)),
                    ),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  void _editar(BuildContext context, Usuario u) => unawaited(abrirHoja<void>(context, (_) => _HojaDatos(u)));

  Future<void> _salir(BuildContext context) async {
    final api = Servicios.de(context).api;
    if (await preguntar(context, '¿Cerrar sesión?', confirmar: 'Cerrar sesión', cancelar: 'Quedarme')) await api.cerrarSesion();
  }
}

class _HojaDatos extends StatefulWidget {
  const _HojaDatos(this.usuario);

  final Usuario usuario;

  @override
  State<_HojaDatos> createState() => _HojaDatosState();
}

class _HojaDatosState extends State<_HojaDatos> {
  late final _nombre = TextEditingController(text: widget.usuario.nombre);
  late final _telefono = TextEditingController(text: widget.usuario.telefono);
  String? _error;
  bool _guardando = false;

  @override
  void dispose() {
    _nombre.dispose();
    _telefono.dispose();
    super.dispose();
  }

  Future<void> _guardar() async {
    if (_nombre.text.trim().isEmpty) return setState(() => _error = 'Escribe tu nombre');
    setState(() {
      _guardando = true;
      _error = null;
    });
    final api = Servicios.de(context).api;
    try {
      final r = await api.patch('/auth/profile', {'name': _nombre.text.trim(), 'phone': _telefono.text.trim()});
      await api.cambiarUsuario((r['user'] as Map).cast());
      avisar('Tus datos se guardaron', TipoAviso.bien);
      if (mounted) Navigator.pop(context);
    } on ErrorApi catch (error) {
      if (mounted) {
        setState(() {
          _error = mensajeDe(error, 'No se pudieron guardar tus datos');
          _guardando = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Hoja(
    titulo: 'Tus datos',
    ocupada: _guardando,
    pie: [Boton('Guardar cambios', alTocar: _guardar, ocupado: _guardando ? 'Guardando...' : null)],
    child: AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 16), child: Mensaje(_error!)),
          Campo('Nombre completo', control: _nombre, mayusculas: TextCapitalization.words, sugerencias: const [AutofillHints.name]),
          Campo(
            'Teléfono',
            control: _telefono,
            teclado: TextInputType.phone,
            ejemplo: '0999999999',
            sugerencias: const [AutofillHints.telephoneNumber],
            siguiente: false,
            alEnviar: _guardar,
          ),
          Text('El correo (${widget.usuario.correo}) no se puede cambiar.', style: Letra.gris),
        ],
      ),
    ),
  );
}

/// Una lista de cosas guardadas: cargando, sin nada, con error o con sus fichas. La usan direcciones y tarjetas.
class PantallaGuardados<T> extends StatefulWidget {
  const PantallaGuardados({
    super.key,
    required this.titulo,
    required this.icono,
    required this.vacio,
    required this.ruta,
    required this.leer,
    required this.nuevo,
    required this.formulario,
    required this.ficha,
  });

  final String titulo;
  final Trazo icono;

  /// Qué se gana guardando algo aquí.
  final (String titulo, String texto) vacio;
  final String ruta;
  final List<T> Function(Datos datos) leer;
  final String nuevo;

  /// La hoja para añadir o cambiar. Devuelve true si guardó.
  final Widget Function(T? actual) formulario;
  final Widget Function(T uno, AccionesGuardado acciones) ficha;

  @override
  State<PantallaGuardados<T>> createState() => _PantallaGuardadosState<T>();
}

/// Lo que puede hacer cada ficha con lo suyo.
class AccionesGuardado {
  const AccionesGuardado({required this.editar, required this.principal, required this.eliminar});

  final VoidCallback editar;
  final Future<void> Function(String id, String hecho) principal;
  final Future<void> Function(String id, String pregunta, String hecho) eliminar;
}

class _PantallaGuardadosState<T> extends State<PantallaGuardados<T>> {
  List<T>? _lista;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  Future<void> _cargar() async {
    try {
      final datos = await Servicios.de(context).api.get(widget.ruta);
      if (mounted) {
        setState(() {
          _lista = widget.leer(datos);
          _error = null;
        });
      }
    } on ErrorApi catch (error) {
      if (mounted) setState(() => _error = error);
    }
  }

  Future<void> _abrir([T? actual]) async {
    if (await abrirHoja<bool>(context, (_) => widget.formulario(actual)) ?? false) await _cargar();
  }

  Future<void> _hacer(Future<Datos> Function(Api api) accion, String hecho) async {
    try {
      await accion(Servicios.de(context).api);
      avisar(hecho, TipoAviso.bien);
      await _cargar();
    } on ErrorApi catch (error) {
      avisar(mensajeDe(error, 'No se pudo hacer el cambio'));
    }
  }

  AccionesGuardado _acciones(T uno) => AccionesGuardado(
    editar: () => _abrir(uno),
    principal: (id, hecho) => _hacer((api) => api.patch('${widget.ruta}/$id/default'), hecho),
    eliminar: (id, pregunta, hecho) async {
      if (await preguntar(context, pregunta, confirmar: 'Eliminar', peligro: true)) await _hacer((api) => api.delete('${widget.ruta}/$id'), hecho);
    },
  );

  @override
  Widget build(BuildContext context) {
    final lista = _lista;
    return Scaffold(
      body: Column(
        children: [
          BarraArriba(titulo: widget.titulo, volver: true),
          Expanded(
            child: lista == null
                ? (_error == null
                      ? const Cargando('Cargando...')
                      : ListView(
                          padding: EdgeInsets.zero,
                          children: [
                            Vacio(
                              icono: Trazo.alerta,
                              titulo: 'No se pudo cargar',
                              texto: mensajeDe(_error!, 'Inténtalo de nuevo en un momento.'),
                              salida: Boton(
                                'Intentar de nuevo',
                                ancho: false,
                                alTocar: () {
                                  setState(() => _error = null);
                                  _cargar();
                                },
                              ),
                            ),
                          ],
                        ))
                : lista.isEmpty
                ? ListView(
                    padding: EdgeInsets.zero,
                    children: [Vacio(icono: widget.icono, titulo: widget.vacio.$1, texto: widget.vacio.$2)],
                  )
                : RefreshIndicator(
                    color: Colores.mora,
                    backgroundColor: Colores.blanco,
                    onRefresh: _cargar,
                    child: ListView.separated(
                      padding: const EdgeInsets.all(margen),
                      itemCount: lista.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 12),
                      itemBuilder: (_, i) => widget.ficha(lista[i], _acciones(lista[i])),
                    ),
                  ),
          ),
          if (lista != null)
            PieFijo(
              child: Boton(widget.nuevo, icono: Trazo.mas, grande: true, alTocar: _abrir),
            ),
        ],
      ),
    );
  }
}

/// Una cosa guardada, con sus acciones debajo y separadas para no tocar una por otra.
class FichaGuardada extends StatelessWidget {
  const FichaGuardada({super.key, required this.icono, required this.titulo, required this.lineas, required this.principal, required this.acciones});

  final Trazo icono;
  final String titulo;
  final List<String> lineas;
  final bool principal;
  final List<Widget> acciones;

  @override
  Widget build(BuildContext context) => Caja(
    relleno: const EdgeInsets.fromLTRB(16, 16, 8, 6),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icono(icono, color: Colores.mora, tamano: 24),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(titulo, style: Letra.asap(17, peso: 600, alto: 1.3)),
                      if (principal) const Insignia('Principal'),
                    ],
                  ),
                  for (final l in lineas) Text(l, style: Letra.asap(15, color: Colores.gris)),
                ],
              ),
            ),
          ],
        ),
        Row(mainAxisAlignment: MainAxisAlignment.end, children: acciones),
      ],
    ),
  );
}
