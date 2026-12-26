package app.viucore.display

import android.webkit.JavascriptInterface
import org.json.JSONObject

/**
 * JavaScript-Brücke „ViuCoreApp“. Kiosk-Funktionen nur für Seiten vom eingestellten ViuCore-Server,
 * Einrichtung (Suche, Verbinden) nur für die eingebauten Seiten.
 * Aufrufe kommen auf einem Hintergrund-Thread an → alles Sichtbare per main.post.
 */
class Bridge(private val a: MainActivity) {
    private fun kiosk(): Boolean {
        val b = a.base ?: return false
        return sameOrigin(a.pageUrl, b)
    }

    private fun asset(): Boolean = a.pageUrl.startsWith(ASSET)

    private fun ui(f: () -> Unit) {
        a.main.post { f() }
    }

    @JavascriptInterface
    fun info(): String = if (kiosk() || asset()) a.infoJson() else "{}"

    @JavascriptInterface
    fun config(): String = JSONObject()
        .put("base", a.base ?: "")
        .put("version", BuildConfig.VERSION_NAME)
        .toString()

    @JavascriptInterface
    fun setBrightness(pct: Int) {
        if (kiosk()) ui { a.setBrightness(pct) }
    }

    /** true = Bildschirm geht wirklich aus; false = nicht erlaubt (Seite dunkelt dann selbst ab) */
    @JavascriptInterface
    fun screenOff(wakeAt: Double): Boolean {
        if (!kiosk()) return false
        val ok = a.isAdmin()
        ui { a.screenOff(wakeAt.toLong()) }
        return ok
    }

    /** Helligkeit nach Umgebungslicht (Lichtsensor) zwischen min und max % */
    @JavascriptInterface
    fun setAutoBrightness(on: Boolean, min: Int, max: Int) {
        if (kiosk()) ui { a.sensors.setAuto(on, min, max) }
    }

    /** Aufwecken bei Annäherung: "aus", "nah" (Annäherungssensor) oder "kamera" (Bewegung), Empfindlichkeit 1–3 */
    @JavascriptInterface
    fun setMotionWake(mode: String, sens: Int) {
        if (kiosk()) ui { a.setMotionWake(mode, sens) }
    }

    /** Sprachsteuerung: Mikrofon an ViuCore schicken (an/aus) */
    @JavascriptInterface
    fun setVoice(on: Boolean) {
        if (kiosk()) ui { a.setVoice(on) }
    }

    @JavascriptInterface
    fun screenOn() {
        if (kiosk()) ui { a.screenOn() }
    }

    @JavascriptInterface
    fun allowScreenOff() {
        if (kiosk()) ui { a.requestAdmin() }
    }

    @JavascriptInterface
    fun update() {
        if (kiosk()) ui { Updater.start(a) }
    }

    @JavascriptInterface
    fun menu() {
        if (kiosk() || asset()) ui { a.showMenu() }
    }

    /** Einkaufszettel auf dem Gerät: damit er auch ohne Verbindung zu ViuCore da ist (JSON-Liste) */
    @JavascriptInterface
    fun einkauf(): String = if (kiosk() || asset()) a.prefs.getString(KEY_EINKAUF, "[]") ?: "[]" else "[]"

    @JavascriptInterface
    fun einkaufMerken(json: String) {
        if ((kiosk() || asset()) && json.length < 300_000) a.prefs.edit().putString(KEY_EINKAUF, json).apply()
    }

    @JavascriptInterface
    fun reload() {
        if (kiosk() || asset()) ui { a.start() }
    }

    // ---------- Einrichtung ----------

    @JavascriptInterface
    fun resetServer() {
        if (asset()) ui { a.resetServer() }
    }

    @JavascriptInterface
    fun scan() {
        if (asset()) Scanner.scan(a)
    }

    @JavascriptInterface
    fun connect(url: String) {
        if (asset()) Scanner.connect(a, url)
    }
}
