package app.viucore.display

import android.content.Context
import android.net.Uri

const val ASSET = "file:///android_asset/"
const val KEY_BASE = "base"
const val KEY_EINKAUF = "einkauf"

/** Gleiches Schema, gleicher Host, gleicher Port */
fun sameOrigin(url: String, base: String): Boolean {
    val x = Uri.parse(url)
    val y = Uri.parse(base)
    fun port(u: Uri) = if (u.port != -1) u.port else if (u.scheme == "https") 443 else 80
    return x.scheme == y.scheme && x.host.equals(y.host, ignoreCase = true) && port(x) == port(y)
}

/** „192.168.178.131:8080“ → „http://192.168.178.131:8080“ (ohne Pfad) */
fun normalizeBase(input: String): String? {
    var s = input.trim()
    if (s.isEmpty()) return null
    if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://$s"
    val u = Uri.parse(s)
    val host = u.host ?: return null
    val port = if (u.port != -1) ":${u.port}" else ""
    return "${u.scheme}://$host$port"
}

/** Handy statt Tablet: kleinste Bildschirmseite unter 600 dp */
fun istHandy(c: Context): Boolean = c.resources.configuration.smallestScreenWidthDp < 600
