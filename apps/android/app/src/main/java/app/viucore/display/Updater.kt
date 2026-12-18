package app.viucore.display

import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import java.net.HttpURLConnection
import java.net.URL

/** Lädt die neue App vom eigenen ViuCore-Server und übergibt sie dem Android-Installer */
object Updater {
    fun start(a: MainActivity) {
        val base = a.base ?: return
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
            a.toast("Bitte „Apps installieren“ für ViuCore erlauben und dann erneut aktualisieren")
            try {
                a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName)))
            } catch (e: Exception) {
                // ältere Geräte: Einstellung „Unbekannte Quellen“
            }
            return
        }
        a.toast("Update wird geladen …")
        Thread {
            try {
                val installer = a.packageManager.packageInstaller
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
                val id = installer.createSession(params)
                installer.openSession(id).use { session ->
                    val c = Tls.open(a, "$base/app/viucore-display.apk")
                    c.connectTimeout = 10_000
                    c.readTimeout = 60_000
                    c.inputStream.use { input ->
                        session.openWrite("viucore-display.apk", 0, -1).use { out ->
                            input.copyTo(out)
                            session.fsync(out)
                        }
                    }
                    val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
                    val sender = PendingIntent.getBroadcast(a, 2, Intent(a, InstallReceiver::class.java), flags).intentSender
                    session.commit(sender)
                }
            } catch (e: Exception) {
                a.main.post { a.toast("Update fehlgeschlagen: ${e.message}") }
            }
        }.start()
    }
}
