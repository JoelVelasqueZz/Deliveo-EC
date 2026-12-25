import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/pedido.dart';
import '../datos/tienda.dart';
import '../piezas/entrada.dart';
import '../piezas/seguimiento.dart';
import 'pedido.dart';
import 'restaurantes.dart';

/// Lo que viene en camino, como comandas; lo anterior, en una lista.
class Pedidos extends StatefulWidget {
  const Pedidos({super.key});

  @override
  State<Pedidos> createState() => _PedidosState();
}

class _PedidosState extends State<Pedidos> {
  String? _filtro;

  Future<void> _filtrar() async {
    final e = await abrirHoja<String>(
      context,
      (context) => Hoja(
        titulo: 'Ver pedidos',
        child: Wrap(
          spacing: 8,
          runSpacing: 10,
          children: [
            Ficha('Todos', elegida: _filtro == null, alTocar: () => Navigator.pop(context, '')),
            for (final MapEntry(:key, :value) in estados.entries) Ficha(value, elegida: _filtro == key, alTocar: () => Navigator.pop(context, key)),
          ],
        ),
      ),
    );
    if (e != null && mounted) setState(() => _filtro = e.isEmpty ? null : e);
  }

  @override
  Widget build(BuildContext context) {
    final tienda = Tienda.de(context);
    return ListenableBuilder(
      listenable: tienda,
      builder: (context, _) {
        final cargador = tienda.pedidos;
        return Column(
          children: [
            BarraArriba(
              titulo: 'Tus pedidos',
              acciones: [
                if (cargador != null) ...[
                  BotonIcono(
                    Trazo.filtro,
                    nombre: _filtro == null ? 'Filtrar por estado' : 'Filtro: ${estados[_filtro]}',
                    color: _filtro == null ? Colores.tinta : Colores.mora,
                    alTocar: _filtrar,
                  ),
                  const CampanaCliente(),
                ],
              ],
            ),
            Expanded(
              child: cargador == null
                  ? const HaceFaltaEntrar(
                      icono: Trazo.comanda,
                      titulo: 'Sigue tus pedidos',
                      texto: 'Entra para ver cómo avanza lo que pediste y repetir lo que te gustó.',
                    )
                  : ListenableBuilder(listenable: cargador, builder: (context, _) => _lista(tienda, cargador)),
            ),
          ],
        );
      },
    );
  }

  Widget _lista(Tienda tienda, Cargador<List<Pedido>> cargador) {
    final todos = cargador.datos;
    if (todos == null) {
      return cargador.error == null ? const Cargando('Cargando tus pedidos...') : Center(child: NoCargo(cargador, titulo: 'No pudimos cargar tus pedidos'));
    }
    final vistos = _filtro == null ? todos : todos.where((p) => p.estado == _filtro).toList();
    final enCurso = vistos.where((p) => !p.terminado).toList();
    final anteriores = vistos.where((p) => p.terminado).toList();
    return RefreshIndicator(
      color: Colores.mora,
      backgroundColor: Colores.blanco,
      onRefresh: cargador.cargar,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(child: FranjaSinConexion(cargador)),
          if (_filtro != null)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(margen, 14, margen, 0),
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Ficha('${estados[_filtro]}, quitar filtro', icono: Trazo.cerrar, elegida: true, alTocar: () => setState(() => _filtro = null)),
                ),
              ),
            ),
          if (vistos.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Vacio(
                icono: Trazo.comanda,
                titulo: _filtro == null ? 'Todavía no tienes pedidos' : 'No tienes pedidos así',
                texto: _filtro == null ? 'Cuando pidas algo, su comanda aparecerá aquí.' : 'Ninguno está en "${estados[_filtro]}".',
                salida: _filtro == null ? Boton('Ver restaurantes', ancho: false, alTocar: () => tienda.pestana.value = 0) : null,
              ),
            ),
          if (enCurso.isNotEmpty)
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(margen, 20, margen, 8),
              sliver: SliverList.separated(
                itemCount: enCurso.length,
                separatorBuilder: (_, _) => const SizedBox(height: 18),
                itemBuilder: (_, i) => _EnCurso(enCurso[i]),
              ),
            ),
          if (anteriores.isNotEmpty) ...[
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(margen, 24, margen, 10),
                child: Semantics(header: true, child: Text('Anteriores', style: Letra.sansita(22))),
              ),
            ),
            SliverList.separated(
              itemCount: anteriores.length,
              separatorBuilder: (_, _) => const Divider(height: 1, color: Colores.linea),
              itemBuilder: (_, i) => _Anterior(anteriores[i]),
            ),
          ],
          const SliverToBoxAdapter(child: SizedBox(height: 28)),
        ],
      ),
    );
  }
}

class _EnCurso extends StatelessWidget {
  const _EnCurso(this.pedido);

  final Pedido pedido;

  @override
  Widget build(BuildContext context) {
    final p = pedido;
    final pagar = p.estado == 'pending' && !p.conComprobante;
    return CorrePorElRiel(
      key: ValueKey(p.id),
      estado: p.estado,
      child: Pulsable(
        alTocar: () => irA(context, PantallaPedido(p.id, desde: p)),
        construir: (context, pulsado) => Opacity(
          opacity: pulsado ? 0.85 : 1,
          child: Comanda(
            filo: p.filo,
            child: Pila(
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p.titular, style: Letra.sansita(23)),
                    if (p.cuando != null) Text(p.cuando!, style: Letra.asap(17, peso: 600)),
                    const SizedBox(height: 4),
                    Text('${p.restauranteNombre}, ${dinero(p.total)}', style: Letra.gris),
                  ],
                ),
                if (p.avance != null) Avance(p),
                if (pagar) Boton('Completar el pago', alTocar: () => irA(context, PantallaPedido(p.id, desde: p))),
                if (p.tocaPin)
                  Row(
                    children: [
                      Expanded(child: Text('Tu PIN', style: Letra.fuerte)),
                      Semantics(
                        label: p.pinBloqueado ? 'Bloqueado' : p.pin.split('').join(' '),
                        excludeSemantics: true,
                        child: Text(
                          p.pinBloqueado ? 'Bloqueado' : p.pin,
                          style: Letra.cifra(p.pinBloqueado ? 18 : 30, color: p.pinBloqueado ? Colores.rojo : Colores.tinta),
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Anterior extends StatelessWidget {
  const _Anterior(this.pedido);

  final Pedido pedido;

  @override
  Widget build(BuildContext context) {
    final p = pedido;
    return ColoredBox(
      color: Colores.blanco,
      child: Column(
        children: [
          Pulsable(
            alTocar: () => irA(context, PantallaPedido(p.id, desde: p)),
            construir: (context, pulsado) => Container(
              color: pulsado ? Colores.panel : null,
              padding: const EdgeInsets.fromLTRB(margen, 14, margen, 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(p.restauranteNombre.isEmpty ? 'Pedido ${p.numeroCorto}' : p.restauranteNombre, style: Letra.asap(17, peso: 600, alto: 1.25)),
                        const SizedBox(height: 2),
                        Text(fechaYHora(p.d['created_at']), style: Letra.gris),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(dinero(p.total), style: Letra.asap(17, peso: 700, cifras: true)),
                      const SizedBox(height: 4),
                      Insignia(p.estadoCorto, tono: p.entregado ? Tono.bien : Tono.neutro),
                    ],
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(margen, 0, margen, 14),
            child: Align(alignment: Alignment.centerLeft, child: PedirDeNuevo(p, ancho: false)),
          ),
        ],
      ),
    );
  }
}
