package ec.deliveo.cliente

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.IOException

/** Guarda el comprobante donde elija la persona y lo abre. Con el selector del teléfono no hace falta ningún permiso. */
class MainActivity : FlutterActivity() {
    private var respuesta: MethodChannel.Result? = null
    private var contenido: ByteArray? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "ec.deliveo/archivos").setMethodCallHandler { llamada, resultado ->
            if (llamada.method != "guardarPdf") return@setMethodCallHandler resultado.notImplemented()
            if (respuesta != null) return@setMethodCallHandler resultado.success(false)
            respuesta = resultado
            contenido = llamada.argument<ByteArray>("contenido")
            try {
                startActivityForResult(
                    Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(PDF)
                        .putExtra(Intent.EXTRA_TITLE, llamada.argument<String>("nombre")),
                    GUARDAR,
                )
            } catch (error: ActivityNotFoundException) {
                terminar { it.error("sin_selector", error.message, null) }
            }
        }
    }

    private fun terminar(responder: (MethodChannel.Result) -> Unit) {
        respuesta?.let(responder)
        respuesta = null
        contenido = null
    }

    @Deprecated("Es la forma que admite FlutterActivity")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != GUARDAR) return
        val destino = data?.data
        val bytes = contenido
        if (resultCode != Activity.RESULT_OK || destino == null || bytes == null) return terminar { it.success(false) }
        try {
            contentResolver.openOutputStream(destino)?.use { it.write(bytes) } ?: throw IOException("sin acceso al archivo")
        } catch (error: IOException) {
            return terminar { it.error("no_guardado", error.message, null) }
        }
        terminar { it.success(true) }
        try {
            startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(destino, PDF).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        } catch (error: ActivityNotFoundException) {
            // Sin una app que abra PDF, queda guardado igual
        }
    }

    private companion object {
        const val GUARDAR = 71
        const val PDF = "application/pdf"
    }
}
