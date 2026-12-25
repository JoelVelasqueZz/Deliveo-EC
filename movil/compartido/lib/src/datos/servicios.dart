import 'package:flutter/widgets.dart';

import 'api.dart';
import 'avisador.dart';
import 'cargador.dart';
import 'en_vivo.dart';
import 'telefono.dart';

/// Un aviso de la campana: "Recibiste una propina".
class Notificacion {
  Notificacion(this.datos)
    : id = '${datos['id'] ?? ''}',
      tipo = '${datos['type'] ?? ''}',
      // Los avisos anteriores al diseño nuevo empiezan con un emoji
      titulo = '${datos['title'] ?? ''}'.replaceFirst(RegExp(r'^[^\p{L}\p{N}¡¿]+', unicode: true), ''),
      texto = '${datos['message'] ?? ''}',
      leida = datos['is_read'] == true,
      creada = datos['created_at'],
      pedido = datos['related_order_id'] as String?,
      destino = datos['action_url'] as String?;

  final Datos datos;
  final String id;
  final String tipo;
  final String titulo;
  final String texto;
  final bool leida;
  final Object? creada;
  final String? pedido;
  final String? destino;
}

class Bandeja {
  const Bandeja(this.lista, this.sinLeer);

  Bandeja.de(Datos d)
    : lista = [for (final n in (d['notifications'] as List? ?? const [])) Notificacion((n as Map).cast())],
      sinLeer = (d['unread_count'] as num? ?? 0).toInt();

  final List<Notificacion> lista;
  final int sinLeer;
}

/// Lo que usa toda la app: la sesión, la conexión en vivo y la campana.
class Servicios {
  Servicios(this.api, {required this.app, EnVivo? enVivo, Telefono? telefono}) : enVivo = enVivo ?? EnVivo(api) {
    avisador = Avisador(api, this.enVivo, telefono);
  }

  /// 'repartidor' o 'cliente'. Es el nombre con el que el servidor conoce a esta app.
  final String app;
  bool get esCliente => app == 'cliente';

  final Api api;
  final EnVivo enVivo;
  late final Avisador avisador;

  Cargador<Bandeja>? _bandeja;

  /// La campana. Se crea al entrar y se olvida al salir.
  Cargador<Bandeja> get bandeja => _bandeja ??= Cargador(
    pedir: () => api.get('/notifications?limit=50'),
    leer: Bandeja.de,
    enVivo: enVivo,
    deAvisos: true,
    respaldo: const Duration(seconds: 30),
    alCargar: avisador.revisar,
  );

  /// Se abrió desde un aviso del teléfono: ya está leída.
  Future<void> leida(Notificacion n) async {
    if (n.id.isEmpty) return;
    try {
      await api.patch('/notifications/${n.id}/read');
    } on ErrorApi catch (error) {
      debugPrint('Quedó sin leer: ${error.estado}');
    }
    await _bandeja?.cargar();
  }

  void olvidar() {
    _bandeja?.dispose();
    _bandeja = null;
  }

  static Servicios de(BuildContext context) => context.getInheritedWidgetOfExactType<Alcance>()!.servicios;
}

class Alcance extends InheritedWidget {
  const Alcance({super.key, required this.servicios, required super.child});

  final Servicios servicios;

  @override
  bool updateShouldNotify(Alcance antes) => antes.servicios != servicios;
}
