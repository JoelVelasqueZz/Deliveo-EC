import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/ganancias.dart';
import '../datos/reparto.dart';
import 'inicio.dart';

/// Primero las dos cifras del cierre del día: lo ganado hoy y el efectivo que hay que entregar.
class VistaGanancias extends StatelessWidget {
  const VistaGanancias(this.reparto, {super.key});

  final Reparto reparto;

  @override
  Widget build(BuildContext context) {
    final cargador = reparto.ganancias;
    return ListenableBuilder(
      listenable: cargador,
      builder: (context, _) {
        final g = cargador.datos;
        if (g == null) {
          return cargador.error == null ? const Cargando('Cargando tus ganancias...') : NoCargo(cargador, titulo: 'No se pudieron cargar tus ganancias');
        }
        return Column(
          children: [
            FranjaSinConexion(cargador),
            Expanded(
              child: RefreshIndicator(color: Colores.mora, backgroundColor: Colores.blanco, onRefresh: cargador.cargar, child: _contenido(g)),
            ),
          ],
        );
      },
    );
  }

  Widget _contenido(Ganancias g) => ListView(
    padding: const EdgeInsets.only(bottom: 32),
    children: [
      _Franja(
        children: [
          Text('Hoy ganaste', style: Letra.asap(16, color: Colores.gris)),
          Text(dinero(g.hoy), style: Letra.cifra(52, color: Colores.hojaFuerte)),
          const SizedBox(height: 14),
          Fila('Esta semana', dinero(g.semana)),
          Fila(
            'Desde el inicio',
            dinero(g.total),
            detalle: '${cuantos(g.entregas, 'entrega', 'entregas')}: ${dinero(g.envios)} de envíos y ${dinero(g.propinas)} de propinas',
          ),
          if (g.calificaron > 0)
            Fila(
              'Tu calificación',
              '${g.calificacion.toStringAsFixed(1)} de 5',
              detalle: cuantos(g.calificaron, 'cliente te calificó', 'clientes te calificaron'),
            ),
        ],
      ),
      const SizedBox(height: 10),
      _Franja(
        children: [
          Row(
            children: [
              Expanded(
                child: Text('Efectivo por entregar', style: Letra.asap(16, color: Colores.gris)),
              ),
              Insignia(g.porEntregar > 0 ? 'Pendiente' : 'Al día', tono: g.porEntregar > 0 ? Tono.pide : Tono.bien),
            ],
          ),
          Text(dinero(g.porEntregar), style: Letra.cifra(44)),
          const SizedBox(height: 4),
          Text(
            'Es lo que cobraste en efectivo menos tu ganancia de esos pedidos. Se pone en cero cuando el administrador marca que lo recibió.',
            style: Letra.gris,
          ),
          for (final o in g.enEfectivo) ...[
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 10),
              child: Divider(height: 1, color: Colores.linea),
            ),
            Fila(
              '${o['restaurant_name'] ?? 'Pedido'}, ${numeroDe('${o['id']}')}',
              dinero(o['owed']),
              detalle: '${fechaYHora(o['delivered_at'])}. Cobraste ${dinero(o['collected'])}, ${dinero(o['kept'])} es tuyo',
            ),
          ],
          if (g.recibos.isNotEmpty) ...[
            const SizedBox(height: 18),
            Text('Ya entregado', style: Letra.asap(17, peso: 700)),
            for (final r in g.recibos)
              Fila(fechaYHora(r['created_at']), dinero(r['amount']), detalle: cuantos(numero(r['orders_count']).toInt(), 'pedido', 'pedidos')),
          ],
        ],
      ),
      const SizedBox(height: 10),
      _Franja(
        children: [
          Text('Por día', style: Letra.subtitulo),
          const SizedBox(height: 6),
          if (g.dias.isEmpty) Text('Aquí aparecerá lo que ganes en cada entrega.', style: Letra.gris),
          for (final d in g.dias)
            Fila(
              mayuscula(deDia('${d['date']}')),
              dinero(numero(d['fees']) + numero(d['tips'])),
              detalle: '${cuantos(numero(d['deliveries']).toInt(), 'entrega', 'entregas')}: ${dinero(d['fees'])} de envíos y ${dinero(d['tips'])} de propinas',
            ),
        ],
      ),
    ],
  );
}

class _Franja extends StatelessWidget {
  const _Franja({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    decoration: const BoxDecoration(
      color: Colores.blanco,
      border: Border.symmetric(horizontal: BorderSide(color: Colores.linea)),
    ),
    padding: const EdgeInsets.fromLTRB(margen, 18, margen, 18),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
  );
}
