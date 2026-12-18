package app.viucore.display

import android.net.Uri
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URL
import java.util.Collections
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Findet ViuCore im eigenen Netz: fragt alle Adressen x.x.x.1–254 auf Port 8080 nach /api/health */
object Scanner {
    private const val PORT = 8080

    fun scan(a: MainActivity) {
        Thread {
            val found = Collections.synchronizedList(mutableListOf<String>())
            val pool = Executors.newFixedThreadPool(48)
            for (prefix in prefixes()) {
                for (h in 1..254) {
                    pool.execute {
                        val url = "http://$prefix.$h:$PORT"
                        if (probe(url)) found.add(url)
                    }
                }
            }
            pool.shutdown()
            pool.awaitTermination(30, TimeUnit.SECONDS)
            val json = JSONArray(found.sorted()).toString()
            a.main.post { a.web.evaluateJavascript("window.onScan && window.onScan($json)", null) }
        }.start()
    }

    /** Adresse prüfen und speichern; ohne Port wird zusätzlich :8080 probiert */
    fun connect(a: MainActivity, input: String) {
        Thread {
            val n = normalizeBase(input)
            val candidates = when {
                n == null -> emptyList()
                Uri.parse(n).port == -1 -> listOf(n, "$n:$PORT")
                else -> listOf(n)
            }
            val ok = candidates.firstOrNull { probe(it) }
            a.main.post {
                if (ok != null) a.saveBase(ok)
                else a.web.evaluateJavascript("window.onConnectFailed && window.onConnectFailed()", null)
            }
        }.start()
    }

    fun probe(base: String): Boolean = try {
        val c = URL("$base/api/health").openConnection() as HttpURLConnection
        c.connectTimeout = 700
        c.readTimeout = 1500
        try {
            c.responseCode == 200 && c.inputStream.bufferedReader().use { it.readText() }.contains("\"viucore\"")
        } finally {
            c.disconnect()
        }
    } catch (e: Exception) {
        false
    }

    private fun prefixes(): List<String> = try {
        NetworkInterface.getNetworkInterfaces().toList()
            .filter { it.isUp && !it.isLoopback }
            .flatMap { it.inetAddresses.toList() }
            .filterIsInstance<Inet4Address>()
            .filter { it.isSiteLocalAddress }
            .mapNotNull { it.hostAddress?.substringBeforeLast('.') }
            .distinct()
    } catch (e: Exception) {
        emptyList()
    }
}
