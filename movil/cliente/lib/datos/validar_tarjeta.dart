// Las mismas reglas de frontend/src/pago/utilidades/validar-tarjeta.js.

/// Solo dígitos, con el largo de una tarjeta y su dígito de control correcto (Luhn).
bool numeroValido(String numero) {
  final n = numero.replaceAll(RegExp(r'[\s-]'), '');
  if (!RegExp(r'^\d{13,19}$').hasMatch(n)) return false;
  var suma = 0;
  for (var i = 0; i < n.length; i++) {
    var d = n.codeUnitAt(n.length - 1 - i) - 48;
    if (i.isOdd) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    suma += d;
  }
  return suma % 10 == 0;
}

/// 'visa', 'mastercard', 'amex', 'discover' o 'unknown'.
String tipoDe(String numero) {
  final n = numero.replaceAll(RegExp(r'[\s-]'), '');
  if (n.startsWith('4')) return 'visa';
  if (RegExp(r'^5[1-5]|^222[1-9]|^22[3-9]\d|^2[3-6]\d{2}|^27[01]\d|^2720').hasMatch(n)) return 'mastercard';
  if (RegExp(r'^3[47]').hasMatch(n)) return 'amex';
  if (RegExp(r'^6011|^64[4-9]|^65|^622(1(2[6-9]|[3-9]\d)|[2-8]\d{2}|9([01]\d|2[0-5]))').hasMatch(n)) return 'discover';
  return 'unknown';
}

/// De cuántos números es el código de seguridad.
int largoCvv(String tipo) => tipo == 'amex' ? 4 : 3;

/// "4111 1111 1111 1111"; American Express va en 4, 6 y 5.
String conEspacios(String numero) {
  final n = numero.replaceAll(RegExp(r'\D'), '');
  final cortes = tipoDe(n) == 'amex' ? const [4, 10] : const [4, 8, 12];
  final b = StringBuffer();
  for (var i = 0; i < n.length; i++) {
    if (cortes.contains(i)) b.write(' ');
    b.write(n[i]);
  }
  return '$b';
}
