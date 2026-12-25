import 'package:flutter/widgets.dart';

import 'api.dart';
import 'cargador.dart';
import 'en_vivo.dart';

/// Un aviso de la campana: "Recibiste una propina".
class Notificacion {
  Notificacion(Datos d)
    : id = '${d['id']}',
      // Los avisos anteriores al diseño nuevo empiezan con un emoji
      titulo = '${d['title'] ?? ''}'.replaceFirst(RegExp(r'^[^\p{L}\p{N}¡¿]+', unicode: true), ''),
      texto = '${d['message'] ?? ''}',
      leida = d['is_read'] == true,
      creada = d['created_at'],
      pedido = d['related_order_id'] as String?,
      destino = d['action_url'] as String?;

  final String id;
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
  Servicios(this.api, {required this.app, EnVivo? enVivo}) : enVivo = enVivo ?? EnVivo(api);

  /// 'repartidor' o 'cliente'. Es el nombre con el que el servidor conoce a esta app.
  final String app;
  bool get esCliente => app == 'cliente';

  final Api api;
  final EnVivo enVivo;

  Cargador<Bandeja>? _bandeja;

  /// La campana. Se crea al entrar y se olvida al salir.
  Cargador<Bandeja> get bandeja => _bandeja ??= Cargador(
    pedir: () => api.get('/notifications?limit=50'),
    leer: Bandeja.de,
    enVivo: enVivo,
    interesa: (evento) => evento.tipo != 'available',
    respaldo: const Duration(seconds: 30),
  );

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
