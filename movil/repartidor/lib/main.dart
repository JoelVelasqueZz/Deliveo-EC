import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

import 'pantallas/inicio.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final almacen = AlmacenCifrado();
  await Direcciones.recuperar(almacen);
  final servicios = Servicios(
    Api(base: Direcciones.api, almacen: almacen),
    app: 'repartidor',
    telefono: TelefonoAndroid(),
  );
  await servicios.avisador.empezar();
  await servicios.api.recuperar();
  runApp(AppRepartidor(servicios));
}

class AppRepartidor extends StatelessWidget {
  const AppRepartidor(this.servicios, {super.key});

  final Servicios servicios;

  @override
  Widget build(BuildContext context) => AppDeliveo(
    servicios: servicios,
    titulo: 'Deliveo Reparto',
    inicio: ListenableBuilder(
      listenable: servicios.api,
      builder: (context, _) => switch (servicios.api.usuario?.rol) {
        null => const PantallaEntrar(lema: 'Reparte pedidos y mira lo que ganas'),
        // Otra cuenta es otro reparto: la clave deja atrás lo de la anterior
        'delivery' => Inicio(key: ValueKey(servicios.api.usuario!.id)),
        _ => const PantallaOtraCuenta(
          titulo: 'Esta app es para repartidores',
          texto: 'Tu cuenta no tiene ese permiso. Lo da el administrador de Deliveo. Para pedir comida, entra en la web.',
        ),
      },
    ),
  );
}
