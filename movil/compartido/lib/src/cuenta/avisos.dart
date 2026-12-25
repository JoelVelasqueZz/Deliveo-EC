import 'package:flutter/material.dart';

import '../datos/api.dart';
import '../datos/formato.dart';
import '../datos/servicios.dart';
import '../diseno/avisos.dart';
import '../diseno/estilo.dart';
import '../diseno/hoja.dart';
import '../diseno/marco.dart';
import '../diseno/piezas.dart';
import '../diseno/trazos.dart';
import 'app.dart';

/// La campana con cuántos avisos hay sin leer.
class Campana extends StatelessWidget {
  const Campana({super.key, required this.vacio, this.alAbrir});

  final String vacio;

  /// Qué hacer al tocar un aviso, además de marcarlo como leído.
  final void Function(BuildContext context, Notificacion aviso)? alAbrir;

  @override
  Widget build(BuildContext context) {
    final bandeja = Servicios.de(context).bandeja;
    return ListenableBuilder(
      listenable: bandeja,
      builder: (context, _) => BotonIcono(
        Trazo.campana,
        nombre: 'Notificaciones',
        cuenta: bandeja.datos?.sinLeer ?? 0,
        alTocar: () => irA(context, PantallaAvisos(vacio: vacio, alAbrir: alAbrir)),
      ),
    );
  }
}

/// Pide el permiso de avisos. Si ya se negó, Android no vuelve a preguntar: se dice dónde cambiarlo.
Future<bool> activarAvisos(Servicios s) async {
  if (await s.avisador.pedirPermiso()) return true;
  avisar('Para recibirlos, permite las notificaciones en Ajustes > Aplicaciones > ${s.esCliente ? 'Deliveo EC' : 'Deliveo Reparto'}.', TipoAviso.info);
  return false;
}

/// Después del primer pedido, que es cuando se entiende para qué sirven. Se pregunta una sola vez.
Future<void> ofrecerAvisos(BuildContext context) async {
  const clave = 'visto_avisos';
  final s = Servicios.de(context);
  if (!s.avisador.disponible || s.avisador.permitido || await s.api.almacen.leer(clave) != null) return;
  await s.api.almacen.guardar(clave, 'si');
  if (!context.mounted) return;
  final si = await preguntar(
    context,
    '¿Te avisamos cómo va?',
    texto: 'Te llega una notificación en cada paso de tu pedido, aunque estés en otra app.',
    confirmar: 'Sí, avísame',
    cancelar: 'Ahora no',
  );
  if (si) await activarAvisos(s);
}

/// Se ve mientras los avisos del teléfono están apagados.
class _AvisosApagados extends StatelessWidget {
  const _AvisosApagados();

  @override
  Widget build(BuildContext context) {
    final s = Servicios.de(context);
    return ListenableBuilder(
      listenable: s.avisador,
      builder: (context, _) => !s.avisador.disponible || s.avisador.permitido
          ? const SizedBox.shrink()
          : Container(
              color: Colores.panel,
              padding: const EdgeInsets.fromLTRB(margen, 12, 12, 12),
              child: Row(
                children: [
                  Expanded(child: Text('Los avisos del teléfono están apagados.', style: Letra.asap(15.5, alto: 1.3))),
                  const SizedBox(width: 12),
                  Boton('Activar', ancho: false, tipo: TipoBoton.borde, alTocar: () => activarAvisos(s)),
                ],
              ),
            ),
    );
  }
}

class PantallaAvisos extends StatefulWidget {
  const PantallaAvisos({super.key, required this.vacio, this.alAbrir});

  final String vacio;
  final void Function(BuildContext context, Notificacion aviso)? alAbrir;

  @override
  State<PantallaAvisos> createState() => _PantallaAvisosState();
}

class _PantallaAvisosState extends State<PantallaAvisos> {
  late final _servicios = Servicios.de(context);
  late final _bandeja = _servicios.bandeja;

  @override
  void initState() {
    super.initState();
    _bandeja.cargar();
  }

  Future<void> _cambiar(Future<Datos> Function(Api api) accion, String siFalla) async {
    try {
      await accion(_servicios.api);
    } on ErrorApi catch (error) {
      avisar(mensajeDe(error, siFalla));
    }
    await _bandeja.cargar();
  }

  Future<void> _abrir(Notificacion n) async {
    widget.alAbrir?.call(context, n);
    if (!n.leida) await _cambiar((api) => api.patch('/notifications/${n.id}/read'), 'No se pudo marcar como leída');
  }

  Future<void> _borrar(Notificacion n) async {
    final b = _bandeja.datos;
    // Se quita ya: Dismissible no admite que siga en la lista
    if (b != null) {
      _bandeja.poner(
        Bandeja([
          for (final x in b.lista)
            if (x.id != n.id) x,
        ], b.sinLeer - (n.leida ? 0 : 1)),
      );
    }
    await _cambiar((api) => api.delete('/notifications/${n.id}'), 'No se pudo eliminar la notificación');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListenableBuilder(
      listenable: _bandeja,
      builder: (context, _) {
        final b = _bandeja.datos;
        return Column(
          children: [
            BarraArriba(
              titulo: 'Notificaciones',
              volver: true,
              acciones: [
                if ((b?.sinLeer ?? 0) > 0)
                  Boton(
                    'Marcar leídas',
                    ancho: false,
                    tipo: TipoBoton.fantasma,
                    etiqueta: 'Marcar todas como leídas',
                    alTocar: () => _cambiar((api) => api.patch('/notifications/mark-all-read'), 'No se pudieron marcar como leídas'),
                  ),
              ],
            ),
            const _AvisosApagados(),
            Expanded(
              child: b == null
                  ? (_bandeja.error == null
                        ? const Cargando('Cargando notificaciones...')
                        : Vacio(
                            icono: Trazo.alerta,
                            titulo: 'No se pudieron cargar',
                            texto: mensajeDe(_bandeja.error!, 'Inténtalo de nuevo en un momento.'),
                            salida: Boton('Intentar de nuevo', ancho: false, alTocar: _bandeja.cargar),
                          ))
                  : RefreshIndicator(
                      color: Colores.mora,
                      backgroundColor: Colores.blanco,
                      onRefresh: _bandeja.cargar,
                      child: b.lista.isEmpty
                          ? ListView(
                              padding: EdgeInsets.zero,
                              children: [Vacio(icono: Trazo.campana, titulo: 'No tienes notificaciones', texto: widget.vacio)],
                            )
                          : ListView.separated(
                              padding: EdgeInsets.only(bottom: MediaQuery.viewPaddingOf(context).bottom),
                              itemCount: b.lista.length,
                              separatorBuilder: (_, _) => const Divider(height: 1, color: Colores.linea),
                              itemBuilder: (_, i) => _FilaAviso(b.lista[i], alTocar: () => _abrir(b.lista[i]), alBorrar: () => _borrar(b.lista[i])),
                            ),
                    ),
            ),
          ],
        );
      },
    ),
  );
}

class _FilaAviso extends StatelessWidget {
  const _FilaAviso(this.n, {required this.alTocar, required this.alBorrar});

  final Notificacion n;
  final VoidCallback alTocar;
  final VoidCallback alBorrar;

  @override
  Widget build(BuildContext context) => Dismissible(
    key: ValueKey(n.id),
    direction: DismissDirection.endToStart,
    onDismissed: (_) => alBorrar(),
    background: Container(
      color: Colores.rojoSuave,
      alignment: Alignment.centerRight,
      padding: const EdgeInsets.only(right: 20),
      child: Text('Eliminar', style: Letra.asap(16, peso: 600, color: Colores.rojoFuerte)),
    ),
    child: ColoredBox(
      color: Colores.blanco,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Pulsable(
              alTocar: alTocar,
              construir: (context, pulsado) => Container(
                color: pulsado ? Colores.panel : null,
                padding: const EdgeInsets.fromLTRB(margen, 14, 4, 14),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(top: 7, right: 10),
                      child: Semantics(
                        label: n.leida ? null : 'Sin leer',
                        child: Container(
                          width: 9,
                          height: 9,
                          decoration: BoxDecoration(color: n.leida ? null : Colores.mora, shape: BoxShape.circle),
                        ),
                      ),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(n.titulo, style: Letra.asap(17, peso: n.leida ? 600 : 700, alto: 1.3)),
                          Text(n.texto, style: Letra.asap(15.5)),
                          const SizedBox(height: 2),
                          Text(haceCuanto(n.creada), style: Letra.asap(13, color: Colores.gris)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(top: 6, right: 4),
            child: BotonIcono(Trazo.borrar, nombre: 'Eliminar: ${n.titulo}', color: Colores.gris, alTocar: alBorrar),
          ),
        ],
      ),
    ),
  );
}
