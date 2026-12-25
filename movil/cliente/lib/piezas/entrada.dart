import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import '../datos/tienda.dart';
import '../pantallas/registro.dart';

/// Lleva a iniciar sesión. "despues" es lo que se iba a hacer: sigue solo en cuanto entra.
void pedirEntrada(BuildContext context, {void Function(BuildContext context)? despues}) {
  Tienda.de(context).alEntrar = despues;
  irA(
    context,
    Builder(
      builder: (context) => PantallaEntrar(
        volver: true,
        pie: Center(child: Enlace('¿No tienes cuenta? Créala aquí', alTocar: () => irA(context, const PantallaRegistro()))),
      ),
    ),
  );
}

/// Lo que se ve en una pestaña que necesita cuenta.
class HaceFaltaEntrar extends StatelessWidget {
  const HaceFaltaEntrar({super.key, required this.icono, required this.titulo, required this.texto});

  final Trazo icono;
  final String titulo;
  final String texto;

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      child: Vacio(
        icono: icono,
        titulo: titulo,
        texto: texto,
        salida: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 320),
          child: Pila(
            hueco: 10,
            children: [
              Boton('Iniciar sesión', grande: true, alTocar: () => pedirEntrada(context)),
              Boton('Crear una cuenta', tipo: TipoBoton.borde, grande: true, alTocar: () => irA(context, const PantallaRegistro())),
            ],
          ),
        ),
      ),
    ),
  );
}
