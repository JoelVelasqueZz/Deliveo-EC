import 'package:compartido/compartido.dart';
import 'package:flutter/widgets.dart';

import 'datos/tienda.dart';
import 'pantallas/inicio.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final almacen = AlmacenCifrado();
  await Direcciones.recuperar(almacen);
  final servicios = Servicios(
    Api(base: Direcciones.api, almacen: almacen),
    app: 'cliente',
    telefono: TelefonoAndroid(),
  );
  await servicios.avisador.empezar();
  await servicios.api.recuperar();
  final tienda = Tienda(servicios);
  await tienda.empezar();
  runApp(AppCliente(tienda));
}

class AppCliente extends StatelessWidget {
  const AppCliente(this.tienda, {super.key});

  final Tienda tienda;

  @override
  Widget build(BuildContext context) => AlcanceTienda(
    tienda: tienda,
    child: AppDeliveo(
      servicios: tienda.servicios,
      titulo: 'Deliveo EC',
      inicio: ListenableBuilder(
        listenable: tienda,
        // Sin cuenta también se mira: solo hace falta entrar para pedir
        builder: (context, _) => tienda.puedePedir
            ? const Inicio()
            : const PantallaOtraCuenta(
                titulo: 'Esta app es para pedir comida',
                texto: 'Con tu cuenta de trabajo no se hacen pedidos. Entra con una de cliente.',
              ),
      ),
    ),
  );
}
