import 'package:compartido/compartido.dart';
import 'package:flutter/material.dart';

class PantallaRegistro extends StatefulWidget {
  const PantallaRegistro({super.key});

  @override
  State<PantallaRegistro> createState() => _PantallaRegistroState();
}

class _PantallaRegistroState extends State<PantallaRegistro> {
  final _nombre = TextEditingController();
  final _correo = TextEditingController();
  final _telefono = TextEditingController();
  final _clave = TextEditingController();
  bool _revisado = false;
  bool _creando = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_nombre, _correo, _telefono, _clave]) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _correoBien => RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(_correo.text.trim());
  bool get _claveBien => _clave.text.length >= 6;

  Future<void> _crear() async {
    if (_creando) return;
    if (_nombre.text.trim().isEmpty || !_correoBien || !_claveBien) return setState(() => _revisado = true);
    setState(() {
      _creando = true;
      _error = null;
    });
    final api = Servicios.de(context).api;
    try {
      final d = await api.pedir(
        'POST',
        '/auth/register',
        cuerpo: {'name': _nombre.text.trim(), 'email': _correo.text.trim(), 'phone': _telefono.text.trim(), 'password': _clave.text},
        sinSesion: true,
      );
      if (mounted) FocusScope.of(context).unfocus();
      await api.abrirSesion(d); // al abrirse la sesión se vuelve sola a donde estaba
    } on ErrorApi catch (e) {
      if (mounted) setState(() => _error = mensajeDe(e, 'No se pudo crear tu cuenta'));
    } finally {
      if (mounted) setState(() => _creando = false);
    }
  }

  @override
  Widget build(BuildContext context) => MarcoAcceso(
    titulo: 'Crear una cuenta',
    volver: true,
    children: [
      if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 18), child: Mensaje(_error!)),
      Campo(
        'Nombre completo',
        control: _nombre,
        mayusculas: TextCapitalization.words,
        sugerencias: const [AutofillHints.name],
        error: _revisado && _nombre.text.trim().isEmpty ? 'Escribe tu nombre' : null,
      ),
      Campo(
        'Correo electrónico',
        control: _correo,
        teclado: TextInputType.emailAddress,
        ejemplo: 'tu@correo.com',
        sugerencias: const [AutofillHints.email],
        error: _revisado && !_correoBien ? 'Revisa tu correo' : null,
      ),
      Campo(
        'Teléfono',
        control: _telefono,
        opcional: true,
        teclado: TextInputType.phone,
        ejemplo: '0999999999',
        sugerencias: const [AutofillHints.telephoneNumber],
        pista: 'Para que el repartidor te llame si no te encuentra.',
      ),
      Campo(
        'Contraseña',
        control: _clave,
        clave: true,
        siguiente: false,
        alEnviar: _crear,
        sugerencias: const [AutofillHints.newPassword],
        pista: 'Mínimo 6 caracteres. Toca el ojo para revisarla.',
        error: _revisado && !_claveBien ? 'Debe tener al menos 6 caracteres' : null,
      ),
      Boton('Crear cuenta', grande: true, alTocar: _crear, ocupado: _creando ? 'Creando tu cuenta...' : null),
    ],
  );
}
