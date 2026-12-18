package app.viucore.display

import android.net.Uri
import android.net.http.SslCertificate
import android.net.http.SslError
import android.os.Build
import android.webkit.CookieManager
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.security.KeyStore
import java.security.MessageDigest
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManagerFactory

/**
 * HTTPS zum eigenen ViuCore-Server ohne CA-Installation auf dem Tablet:
 * ViuCore liefert gekoppelten Tablets sein CA-Zertifikat (/api/device/https). Die App vertraut genau dieser CA
 * (nicht den System-CAs) und wechselt dann von http://host:8080 auf https://host:8443.
 * Ist HTTPS nicht erreichbar oder passt das Zertifikat nicht, geht es auf HTTP zurück – das Tablet bleibt bedienbar.
 *
 * Schutz: Mitlesen im WLAN ist danach ausgeschlossen. Das CA-Zertifikat wird beim ersten Mal über HTTP geholt
 * („trust on first use“) – wer genau in diesem Moment aktiv im WLAN angreift, ist davon nicht erfasst.
 */
object Tls {
    private const val KEY_HTTP = "base_http"
    private const val KEY_CA = "ca_pem"
    private const val KEY_CHECKED = "https_checked"
    private const val INTERVAL = 10 * 60_000L

    @Volatile private var cachedPem: String? = null
    @Volatile private var cachedFactory: SSLSocketFactory? = null
    @Volatile private var running = false

    private fun ca(a: MainActivity): X509Certificate? {
        val pem = a.prefs.getString(KEY_CA, null) ?: return null
        return try {
            parsePem(pem)
        } catch (e: Exception) {
            null
        }
    }

    private fun parsePem(pem: String): X509Certificate {
        val der = android.util.Base64.decode(
            pem.replace(Regex("-----(BEGIN|END) CERTIFICATE-----"), "").replace(Regex("\\s"), ""),
            android.util.Base64.DEFAULT
        )
        return CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(der)) as X509Certificate
    }

    /** SSL nur mit der ViuCore-CA */
    private fun factory(pem: String): SSLSocketFactory {
        if (pem == cachedPem) cachedFactory?.let { return it }
        val ks = KeyStore.getInstance(KeyStore.getDefaultType())
        ks.load(null, null)
        ks.setCertificateEntry("viucore-ca", parsePem(pem))
        val tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
        tmf.init(ks)
        val ctx = SSLContext.getInstance("TLS")
        ctx.init(null, tmf.trustManagers, null)
        return ctx.socketFactory.also {
            cachedPem = pem
            cachedFactory = it
        }
    }

    /** Verbindung zum ViuCore-Server – bei https mit der ViuCore-CA */
    fun open(a: MainActivity, url: String): HttpURLConnection = open(a as android.content.Context, url)

    /** Auch ohne laufende App (Widgets auf dem Startbildschirm) */
    fun open(ctx: android.content.Context, url: String): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        if (c is HttpsURLConnection) ctx.getSharedPreferences("viucore", android.content.Context.MODE_PRIVATE).getString(KEY_CA, null)?.let { c.sslSocketFactory = factory(it) }
        return c
    }

    // ---------- WebView ----------

    /** WebView meldet ein unbekanntes Zertifikat: erlauben, wenn es von der ViuCore-CA stammt und zur Adresse passt */
    fun trusted(a: MainActivity, error: SslError): Boolean {
        val b = a.base ?: return false
        if (!sameOrigin(error.url ?: return false, b)) return false
        val ca = ca(a) ?: return false
        val leaf = x509(error.certificate) ?: return false
        return try {
            leaf.checkValidity()
            leaf.verify(ca.publicKey)
            matchesHost(leaf, Uri.parse(error.url).host ?: "")
        } catch (e: Exception) {
            false
        }
    }

    private fun x509(c: SslCertificate?): X509Certificate? {
        if (c == null) return null
        if (Build.VERSION.SDK_INT >= 29) return c.x509Certificate
        // ältere Android-Versionen (Fire OS 7): Zertifikat steckt im gespeicherten Zustand
        val bytes = SslCertificate.saveState(c)?.getByteArray("x509-certificate") ?: return null
        return try {
            CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(bytes)) as X509Certificate
        } catch (e: Exception) {
            null
        }
    }

    private fun matchesHost(cert: X509Certificate, host: String): Boolean {
        val h = host.trim('[', ']').lowercase()
        val names = cert.subjectAlternativeNames ?: return false
        for (n in names) {
            val typ = n[0] as Int
            val wert = (n[1] as? String)?.lowercase() ?: continue
            if (typ == 2 && wert == h) return true
            if (typ == 7 && try { InetAddress.getByName(wert) == InetAddress.getByName(h) } catch (e: Exception) { false }) return true
        }
        return false
    }

    // ---------- Wechsel HTTP ↔ HTTPS ----------

    private fun httpBase(a: MainActivity): String? {
        val b = a.base ?: return null
        return if (b.startsWith("https://")) a.prefs.getString(KEY_HTTP, null) else b
    }

    /** Nach dem Laden der Kiosk-Seite: höchstens alle 10 Minuten nachsehen, ob HTTPS möglich ist */
    fun check(a: MainActivity) {
        val b = a.base ?: return
        if (b.startsWith("https://") || running) return
        if (System.currentTimeMillis() - a.prefs.getLong(KEY_CHECKED, 0) < INTERVAL) return
        running = true
        a.prefs.edit().putLong(KEY_CHECKED, System.currentTimeMillis()).apply()
        Thread {
            try {
                upgrade(a, b)
            } catch (e: Exception) {
                // HTTPS nicht möglich – bleibt bei HTTP
            } finally {
                running = false
            }
        }.start()
    }

    private fun upgrade(a: MainActivity, http: String) {
        val c = URL("$http/api/device/https").openConnection() as HttpURLConnection
        c.connectTimeout = 4000
        c.readTimeout = 6000
        CookieManager.getInstance().getCookie(http)?.let { c.setRequestProperty("Cookie", it) }
        if (c.responseCode != 200) return
        val j = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
        c.disconnect()
        if (!j.optBoolean("an")) return
        val pem = j.optString("ca")
        val port = j.optInt("port", 8443)
        val ca = parsePem(pem)
        // Fingerabdruck der gelieferten CA muss zur Angabe passen (Übertragungsfehler ausschließen)
        val fp = MessageDigest.getInstance("SHA-256").digest(ca.encoded).joinToString(":") { "%02X".format(it) }
        if (!fp.equals(j.optString("fingerabdruck"), ignoreCase = true)) return
        val host = Uri.parse(http).host ?: return
        val https = "https://${if (host.contains(':')) "[$host]" else host}:$port"
        // Probe: HTTPS mit genau dieser CA erreichbar?
        val t = URL("$https/api/health").openConnection() as HttpsURLConnection
        t.sslSocketFactory = factory(pem)
        t.connectTimeout = 4000
        t.readTimeout = 6000
        val ok = t.responseCode == 200 && t.inputStream.bufferedReader().use { it.readText() }.contains("\"viucore\"")
        t.disconnect()
        if (!ok) return
        a.main.post {
            a.prefs.edit().putString(KEY_CA, pem).putString(KEY_HTTP, http).apply()
            a.toast("Sichere Verbindung (HTTPS) aktiv")
            a.saveBase(https)
            // auf dem Handy einmal anbieten, die CA auch für den Browser zu installieren
            a.main.postDelayed({ anbieten(a) }, 2500)
        }
    }

    /**
     * HTTPS klappt nicht (Server aus, Zertifikat passt nicht). Früher ging die App dann zurück auf HTTP – das ließ sich
     * im Netz erzwingen (fremdes Zertifikat → Klartext). Seit 1.0.19: einmal HTTPS, immer HTTPS. Die App zeigt die
     * Offline-Seite und versucht es weiter; zurück auf HTTP nur über „Server ändern“.
     */
    @Suppress("UNUSED_PARAMETER")
    fun fallback(a: MainActivity): Boolean = false

    /** Kurzform des SHA-256-Fingerabdrucks der gemerkten CA – zum Vergleich mit Verwaltung → HTTPS */
    fun fingerabdruck(a: MainActivity): String? {
        val c = ca(a) ?: return null
        return MessageDigest.getInstance("SHA-256").digest(c.encoded).take(8).joinToString(":") { "%02X".format(it) }
    }

    /** „Server ändern“: alles vergessen */
    fun reset(a: MainActivity) {
        a.prefs.edit().remove(KEY_HTTP).remove(KEY_CA).remove(KEY_CHECKED).apply()
        cachedPem = null
        cachedFactory = null
    }

    fun active(a: MainActivity): Boolean = a.base?.startsWith("https://") == true && httpBase(a) != null

    // ---------- CA auch für Chrome & Co. installieren ----------
    // Die App selbst vertraut der ViuCore-CA ohnehin. Damit auch der Browser des Geräts ViuCore ohne Warnung öffnet,
    // muss die CA ins System: bis Android 10 per Installations-Dialog, ab Android 11 erlaubt Android das nur noch
    // in den Einstellungen – dann legen wir die Datei in „Downloads“ und öffnen die Einstellungen mit Anleitung.

    private const val KEY_CA_ANGEBOTEN = "ca_angeboten"

    /** Nach dem Wechsel auf HTTPS einmal anbieten (Handys – auf dem Wandtablet braucht es das nicht) */
    fun anbieten(a: MainActivity) {
        if (!a.handy || a.prefs.getBoolean(KEY_CA_ANGEBOTEN, false) || a.prefs.getString(KEY_CA, null) == null) return
        a.prefs.edit().putBoolean(KEY_CA_ANGEBOTEN, true).apply()
        android.app.AlertDialog.Builder(a)
            .setTitle("Sichere Verbindung auch im Browser?")
            .setMessage("Die ViuCore-App nutzt jetzt HTTPS. Soll auch Chrome ViuCore ohne Warnung öffnen, installiere einmal das Zertifikat deiner ViuCore.")
            .setPositiveButton("Zertifikat installieren") { _, _ -> installieren(a) }
            .setNegativeButton("Später", null)
            .show()
    }

    /** Aus dem Menü oder nach dem Angebot */
    fun installieren(a: MainActivity) {
        val pem = a.prefs.getString(KEY_CA, null)
        if (pem == null) {
            Thread {
                // HTTPS noch nicht aktiv: CA direkt bei ViuCore holen
                val der = try {
                    val b = httpBase(a) ?: a.base ?: throw Exception("kein Server")
                    val c = URL("$b/tls/viucore-ca.crt").openConnection() as HttpURLConnection
                    c.connectTimeout = 5000
                    if (c.responseCode != 200) null else c.inputStream.use { it.readBytes() }
                } catch (e: Exception) {
                    null
                }
                a.main.post {
                    if (der == null) a.toast("HTTPS ist in ViuCore noch nicht eingerichtet (Verwaltung → HTTPS)")
                    else installierenDer(a, der)
                }
            }.start()
            return
        }
        installierenDer(a, parsePem(pem).encoded)
    }

    private fun installierenDer(a: MainActivity, der: ByteArray) {
        val name = try {
            (CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(der)) as X509Certificate).subjectX500Principal.name
                .substringAfter("CN=").substringBefore(",")
        } catch (e: Exception) {
            "ViuCore CA"
        }
        if (Build.VERSION.SDK_INT < 30) {
            // Android 7–10: System-Dialog installiert die CA direkt (Bestätigung durch den Nutzer)
            try {
                val i = android.security.KeyChain.createInstallIntent()
                    .putExtra(android.security.KeyChain.EXTRA_CERTIFICATE, der)
                    .putExtra(android.security.KeyChain.EXTRA_NAME, name)
                a.startActivity(i)
            } catch (e: Exception) {
                a.toast("Installation nicht möglich: ${e.message}")
            }
            return
        }
        // Android 11+: Datei nach „Downloads“, dann Einstellungen mit Anleitung
        val ok = try {
            val werte = android.content.ContentValues().apply {
                put(android.provider.MediaStore.Downloads.DISPLAY_NAME, "viucore-ca.crt")
                put(android.provider.MediaStore.Downloads.MIME_TYPE, "application/x-x509-ca-cert")
                put(android.provider.MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS)
            }
            val uri = a.contentResolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, werte) ?: throw Exception("Downloads nicht beschreibbar")
            a.contentResolver.openOutputStream(uri)!!.use { it.write(der) }
            true
        } catch (e: Exception) {
            a.toast("Zertifikat konnte nicht gespeichert werden: ${e.message}")
            false
        }
        if (!ok) return
        android.app.AlertDialog.Builder(a)
            .setTitle("Zertifikat installieren")
            .setMessage(
                "Die Datei „viucore-ca.crt“ liegt jetzt in „Downloads“. Android erlaubt das Installieren nur in den Einstellungen:\n\n" +
                    "1. Sicherheit und Datenschutz → Weitere Sicherheitseinstellungen\n" +
                    "2. „Von Gerätespeicher installieren“ (bzw. „Zertifikat installieren“) → „CA-Zertifikat“\n" +
                    "3. „Trotzdem installieren“ → viucore-ca.crt aus Downloads wählen\n\n" +
                    "Zertifikat: $name"
            )
            .setPositiveButton("Einstellungen öffnen") { _, _ ->
                try {
                    a.startActivity(android.content.Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS))
                } catch (e: Exception) {
                    a.startActivity(android.content.Intent(android.provider.Settings.ACTION_SETTINGS))
                }
            }
            .setNegativeButton("Später", null)
            .show()
    }
}
