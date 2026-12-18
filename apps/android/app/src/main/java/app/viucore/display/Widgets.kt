package app.viucore.display

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.CookieManager
import android.widget.RemoteViews
import android.widget.Toast
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Android-Widgets für den Startbildschirm (Handy und Tablet):
 *  - Schalter (1×1): ein Gerät, Antippen schaltet
 *  - Wert (2×1): ein Messwert (Temperatur, Leistung, Akku …), Antippen öffnet die App
 *  - Szenen-Leiste (4×1): bis zu 4 Knöpfe
 * Zustände kommen von ViuCore (/api/device/widget) mit dem Geräte-Cookie der App – nur Entitäten,
 * die auf den Seiten dieses Geräts vorkommen. Aktualisierung: beim Schalten, beim Öffnen der App,
 * sonst alle 30 Minuten (Android-Grenze für Widgets ohne Hintergrunddienst).
 */
data class Zustand(val s: String, val name: String, val einheit: String, val dc: String, val pin: Boolean)

object Widgets {
    const val AKTION_SCHALTEN = "app.viucore.display.SCHALTEN"
    const val EXTRA_ENTITAET = "entitaet"
    private val main = Handler(Looper.getMainLooper())

    /**
     * Angenommener Zustand nach dem Antippen (Entität → Zustand bis Zeitpunkt). Manche Geräte (z. B. Govee über die Cloud)
     * melden ihren neuen Zustand erst nach Sekunden – solange zeigt das Widget sofort den erwarteten Zustand,
     * statt scheinbar nicht zu reagieren. Bestätigt der Server ihn oder läuft die Zeit ab, gilt wieder der echte Zustand.
     */
    private val vorgabe = java.util.concurrent.ConcurrentHashMap<String, Pair<String, Long>>()

    fun prefs(c: Context) = c.getSharedPreferences("widgets", Context.MODE_PRIVATE)

    /**
     * Geräte-Cookie für die Widgets. CookieManager darf außerhalb der laufenden App (Widget-Klick, Hintergrund)
     * nicht zuverlässig benutzt werden – deshalb merkt sich die App den Cookie, solange sie offen ist (Haupt-Thread),
     * und die Widgets nehmen diese Kopie.
     */
    fun keksMerken(c: Context) {
        val b = base(c) ?: return
        try {
            CookieManager.getInstance().getCookie(b)?.let { prefs(c).edit().putString("keks", it).apply() }
        } catch (e: Exception) {
        }
    }
    fun keks(c: Context): String? = prefs(c).getString("keks", null)

    /**
     * Widget-Protokoll zur Fehlersuche: jeder Schritt (Tipp empfangen, Zustand geladen, Befehl gesendet …) mit Uhrzeit.
     * Die letzten 60 Zeilen bleiben im Gerät (App-Menü → Widget-Protokoll), noch nicht gemeldete gehen mit der
     * nächsten Anfrage als Kopfzeile an ViuCore und stehen dort im Log.
     */
    @Synchronized
    fun notiz(c: Context, text: String) {
        val z = java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.GERMANY).format(java.util.Date()) + " " + text
        val p = prefs(c)
        val alle = (p.getString("tagebuch", "")!!.split('\n').filter { it.isNotBlank() } + z).takeLast(60)
        val offen = (p.getString("tagebuch_offen", "")!!.split('\n').filter { it.isNotBlank() } + z).takeLast(25)
        p.edit().putString("tagebuch", alle.joinToString("\n")).putString("tagebuch_offen", offen.joinToString("\n")).commit()
    }
    fun tagebuch(c: Context): String = prefs(c).getString("tagebuch", "")!!.ifBlank { "Noch keine Einträge." }
    fun base(c: Context): String? = c.getSharedPreferences("viucore", Context.MODE_PRIVATE).getString(KEY_BASE, null)
    fun entitaeten(c: Context, id: Int): List<String> = prefs(c).getString("w_$id", "")!!.split(',').filter { it.isNotBlank() }
    fun speichern(c: Context, id: Int, ids: List<String>) = prefs(c).edit().putString("w_$id", ids.joinToString(",")).apply()

    /**
     * Neue Verbindung für jede Widget-Anfrage. Wichtig: keine wiederverwendete Keep-Alive-Verbindung – Node schließt
     * ruhende Verbindungen nach wenigen Sekunden, Android würde den nächsten POST darüber schicken, der dann ohne
     * Wiederholung scheitert (erster Tipp geht, der zweite nicht).
     */
    fun verbindung(c: Context, url: String): java.net.HttpURLConnection {
        val con = Tls.open(c, url)
        con.connectTimeout = 3500
        con.readTimeout = 8000
        con.useCaches = false
        con.setRequestProperty("Connection", "close")
        keks(c)?.let { con.setRequestProperty("Cookie", it) }
        con.setRequestProperty("X-ViuCore-Widget", "1")
        val offen = prefs(c).getString("tagebuch_offen", "")!!
        if (offen.isNotBlank()) {
            con.setRequestProperty("X-ViuCore-Widget-Protokoll", offen.replace('\n', '|').replace(Regex("[^ -~]"), "?").takeLast(1800))
            prefs(c).edit().putString("tagebuch_offen", "").apply()
        }
        return con
    }

    /** Zustände vom Server holen (im Hintergrund-Thread aufrufen) */
    fun laden(c: Context, ids: List<String>): Map<String, Zustand>? {
        val b = base(c) ?: return null
        if (ids.isEmpty()) return emptyMap()
        return try {
            val q = URLEncoder.encode(ids.joinToString(","), "UTF-8")
            val con = verbindung(c, "$b/api/device/widget?ids=$q")
            if (con.responseCode != 200) {
                notiz(c, "laden: HTTP ${con.responseCode}")
                return null.also { con.disconnect() }
            }
            val j = JSONObject(con.inputStream.bufferedReader().use { it.readText() }).getJSONObject("states")
            con.disconnect()
            val jetzt = System.currentTimeMillis()
            j.keys().asSequence().associateWith {
                val o = j.getJSONObject(it)
                var s = o.optString("s")
                vorgabe[it]?.let { (soll, bis) ->
                    if (jetzt > bis || s == soll) vorgabe.remove(it) else s = soll
                }
                Zustand(s, o.optString("n"), o.optString("u"), o.optString("dc"), o.optBoolean("pin"))
            }
        } catch (e: Exception) {
            notiz(c, "laden: ${e.javaClass.simpleName} ${e.message?.take(60) ?: ""}")
            null
        }
    }

    /** Dienst passend zur Art des Geräts; null = nur in der App bedienbar */
    fun dienst(id: String, z: Zustand?): Pair<String, String>? {
        val domain = id.substringBefore('.')
        return when (domain) {
            "light", "switch", "fan", "input_boolean", "automation", "cover", "humidifier" -> domain to "toggle"
            "scene", "script" -> domain to "turn_on"
            "button", "input_button" -> domain to "press"
            // Türschlösser sind in ViuCore nur lesbar – Antippen öffnet nur die App
            "lock" -> null
            "lawn_mower" -> if (z?.s == "mowing") domain to "dock" else domain to "start_mowing"
            "vacuum" -> if (z?.s == "cleaning") domain to "return_to_base" else domain to "start"
            else -> null
        }
    }

    /** Antippen eines Schalters: schalten oder – bei PIN/komplexen Geräten – die App öffnen */
    fun schalten(c: Context, id: String, fertig: () -> Unit = {}) {
        val b = base(c) ?: return oeffnen(c).also { notiz(c, "kein Server gekoppelt"); fertig() }
        Thread {
            notiz(c, "schalten $id: lade Zustand")
            val z = laden(c, listOf(id))?.get(id)
            val d = dienst(id, z)
            notiz(c, "Zustand ${z?.s ?: "?"} -> ${d?.let { it.first + "." + it.second } ?: "App oeffnen"}")
            if (d == null || z?.pin == true) {
                main.post {
                    if (z?.pin == true) Toast.makeText(c, "PIN nötig – bitte in der App schalten", Toast.LENGTH_SHORT).show()
                    oeffnen(c)
                }
                fertig()
                return@Thread
            }
            // sofort sichtbar machen, dass der Tipp angekommen ist
            val umschaltbar = d.second == "toggle" && z != null && (z.s == "on" || z.s == "off" || z.s == "open" || z.s == "closed")
            val alt = z?.s
            vorgabe[id] = (if (umschaltbar) (if (istAn(id, z!!.s)) (if (id.startsWith("cover.")) "closed" else "off") else (if (id.startsWith("cover.")) "open" else "on")) else "schaltet") to System.currentTimeMillis() + 20_000
            alleAktualisieren(c)
            var grund = ""
            val body = JSONObject().put("domain", d.first).put("service", d.second)
                .put("target", JSONObject().put("entity_id", id)).put("data", JSONObject()).toString()
            var code = -1
            // bei Netzfehlern (z. B. ViuCore startet gerade neu) einmal nach kurzer Pause wiederholen
            for (versuch in 1..4) {
                try {
                    val con = verbindung(c, "$b/api/call")
                    con.requestMethod = "POST"
                    con.doOutput = true
                    con.setRequestProperty("Content-Type", "application/json")
                    prefs(c).getString("letzter_fehler", "")?.takeIf { it.isNotEmpty() }?.let { f -> con.setRequestProperty("X-ViuCore-Widget-Fehler", f.replace(Regex("[^ -~]"), "?").take(160)) }
                    con.outputStream.use { it.write(body.toByteArray()) }
                    code = con.responseCode
                    con.disconnect()
                    grund = ""
                    break
                } catch (e: Exception) {
                    grund = e.javaClass.simpleName + (e.message?.let { ": " + it.take(80) } ?: "")
                    notiz(c, "Versuch $versuch: $grund")
                    if (versuch < 4) Thread.sleep(1000)
                }
            }
            notiz(c, "Befehl gesendet: ${if (code > 0) "HTTP $code" else grund}")
            prefs(c).edit().putString("letzter_fehler", if (code in 200..299) "" else "${java.text.SimpleDateFormat("HH:mm", java.util.Locale.GERMANY).format(java.util.Date())} $id: ${if (code > 0) "HTTP $code" else grund}").apply()
            if (code !in 200..299 || !umschaltbar) vorgabe.remove(id)
            if (code !in 200..299 && alt != null) alleAktualisieren(c)
            main.post {
                when {
                    code == 403 -> {
                        Toast.makeText(c, "Nicht erlaubt oder PIN nötig – App wird geöffnet", Toast.LENGTH_SHORT).show()
                        oeffnen(c)
                    }
                    code == 401 -> Toast.makeText(c, "Widget nicht gekoppelt – bitte die ViuCore-App einmal öffnen", Toast.LENGTH_LONG).show()
                    code !in 200..299 -> Toast.makeText(c, "ViuCore nicht erreichbar" + (if (code > 0) " ($code)" else if (grund.isNotEmpty()) " ($grund)" else ""), Toast.LENGTH_LONG).show()
                }
            }
            // Home Assistant bzw. das Gerät braucht einen Moment, bis der neue Zustand da ist: mehrmals nachladen
            Thread.sleep(1500)
            alleAktualisieren(c)
            Thread.sleep(3500)
            alleAktualisieren(c)
            fertig()
            Thread.sleep(10_000)
            alleAktualisieren(c)
            Thread.sleep(10_000)
            alleAktualisieren(c)
        }.start()
    }

    fun oeffnen(c: Context) {
        c.startActivity(Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /** Alle Widgets aller Arten neu zeichnen (im Hintergrund) */
    fun alleAktualisieren(c: Context) {
        val m = AppWidgetManager.getInstance(c)
        for (k in listOf(SchalterWidget::class.java, WertWidget::class.java, SzenenWidget::class.java)) {
            val ids = m.getAppWidgetIds(ComponentName(c, k))
            if (ids.isNotEmpty()) aktualisieren(c, m, ids, k)
        }
    }

    fun aktualisieren(c: Context, m: AppWidgetManager, ids: IntArray, art: Class<*>, fertig: (() -> Unit)? = null) {
        Thread {
            val alle = ids.flatMap { entitaeten(c, it) }.distinct()
            val z = laden(c, alle)
            for (id in ids) {
                val v = when (art) {
                    SchalterWidget::class.java -> schalterAnsicht(c, id, z)
                    WertWidget::class.java -> wertAnsicht(c, id, z)
                    else -> szenenAnsicht(c, id, z)
                }
                try {
                    m.updateAppWidget(id, v)
                } catch (e: Exception) {
                }
            }
            fertig?.invoke()
        }.start()
    }

    // ---------- Ansichten ----------

    private fun klick(c: Context, art: Class<*>, widgetId: Int, slot: Int, entitaet: String): PendingIntent {
        // Über einen kurzen Vordergrund-Dienst: der bekommt sofort Netz. Ein Broadcast im Hintergrund wartet auf
        // Samsung/Android oft Sekunden auf die Netzfreigabe – der erste Verbindungsaufbau lief dann ins Leere.
        val i = Intent(c, WidgetDienst::class.java).setAction(AKTION_SCHALTEN).putExtra(EXTRA_ENTITAET, entitaet)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
        return if (Build.VERSION.SDK_INT >= 26) PendingIntent.getForegroundService(c, widgetId * 10 + slot, i, flags)
        else PendingIntent.getService(c, widgetId * 10 + slot, i, flags)
    }

    private fun appOeffnen(c: Context, widgetId: Int): PendingIntent {
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
        return PendingIntent.getActivity(c, widgetId, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags)
    }

    private fun einrichten(c: Context, widgetId: Int): PendingIntent {
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
        val i = Intent(c, WidgetEinrichten::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return PendingIntent.getActivity(c, 100000 + widgetId, i, flags)
    }

    fun istAn(id: String, s: String): Boolean = when (id.substringBefore('.')) {
        "cover" -> s == "open" || s == "opening"
        "lock" -> s == "unlocked" || s == "open"
        "lawn_mower" -> s == "mowing"
        "vacuum" -> s == "cleaning"
        else -> s == "on" || s == "home" || s == "playing" || s == "heat"
    }

    fun text(id: String, z: Zustand?): String {
        if (z == null) return "…"
        val s = z.s
        if (s == "unavailable") return "nicht erreichbar"
        if (s == "unknown") return "unbekannt"
        if (s == "schaltet") return "schaltet …"
        s.toDoubleOrNull()?.let { n ->
            val t = if (n % 1.0 == 0.0 || kotlin.math.abs(n) >= 100) "%.0f".format(n) else "%.1f".format(n)
            return (t.replace('.', ',') + (if (z.einheit.isNotEmpty()) " " + z.einheit else "")).trim()
        }
        return when (id.substringBefore('.')) {
            "scene", "script", "button", "input_button" -> "Antippen"
            "cover" -> mapOf("open" to "Offen", "closed" to "Geschlossen", "opening" to "Öffnet …", "closing" to "Schließt …")[s] ?: s
            "lock" -> mapOf("locked" to "Verriegelt", "unlocked" to "Entriegelt", "open" to "Offen", "jammed" to "Blockiert")[s] ?: s
            else -> mapOf("on" to "An", "off" to "Aus", "home" to "Zuhause", "not_home" to "Weg", "cleaning" to "Saugt", "docked" to "In der Station", "mowing" to "Mäht")[s] ?: s
        }
    }

    fun symbol(id: String, z: Zustand?): Int = when (id.substringBefore('.')) {
        "light" -> R.drawable.ic_w_licht
        "cover" -> if (z?.dc == "garage" || z?.dc == "gate" || id.contains("garage") || id.contains("tor")) R.drawable.ic_w_garage else R.drawable.ic_w_rollo
        "lock" -> R.drawable.ic_w_schloss
        "scene", "script", "button", "input_button" -> R.drawable.ic_w_szene
        "sensor", "binary_sensor", "weather", "climate" -> R.drawable.ic_w_wert
        else -> R.drawable.ic_w_schalter
    }

    private fun kurz(n: String, max: Int) = if (n.length > max) n.take(max - 1) + "…" else n

    fun schalterAnsicht(c: Context, id: Int, z: Map<String, Zustand>?): RemoteViews {
        val v = RemoteViews(c.packageName, R.layout.widget_schalter)
        val e = entitaeten(c, id).firstOrNull()
        if (e == null || base(c) == null) {
            v.setTextViewText(R.id.name, if (base(c) == null) "App koppeln" else "Antippen")
            v.setTextViewText(R.id.zustand, "einrichten")
            v.setImageViewResource(R.id.symbol, R.drawable.ic_w_schalter)
            v.setOnClickPendingIntent(R.id.wurzel, if (base(c) == null) appOeffnen(c, id) else einrichten(c, id))
            return v
        }
        val st = z?.get(e)
        val an = st != null && istAn(e, st.s)
        v.setTextViewText(R.id.name, kurz(st?.name ?: e, 18))
        v.setTextViewText(R.id.zustand, text(e, st))
        v.setImageViewResource(R.id.symbol, symbol(e, st))
        v.setInt(R.id.wurzel, "setBackgroundResource", if (an) R.drawable.bg_widget_an else R.drawable.bg_widget)
        v.setInt(R.id.symbol, "setColorFilter", if (an) 0xFF0B0E14.toInt() else 0xFFFFB878.toInt())
        v.setTextColor(R.id.name, if (an) 0xFF0B0E14.toInt() else 0xFFF6F1EA.toInt())
        v.setTextColor(R.id.zustand, if (an) 0xCC0B0E14.toInt() else 0xAAF6F1EA.toInt())
        v.setOnClickPendingIntent(R.id.wurzel, klick(c, SchalterWidget::class.java, id, 0, e))
        return v
    }

    fun wertAnsicht(c: Context, id: Int, z: Map<String, Zustand>?): RemoteViews {
        val v = RemoteViews(c.packageName, R.layout.widget_wert)
        val e = entitaeten(c, id).firstOrNull()
        if (e == null || base(c) == null) {
            v.setTextViewText(R.id.name, if (base(c) == null) "App koppeln" else "Wert wählen")
            v.setTextViewText(R.id.wert, "–")
            v.setOnClickPendingIntent(R.id.wurzel, if (base(c) == null) appOeffnen(c, id) else einrichten(c, id))
            return v
        }
        val st = z?.get(e)
        v.setTextViewText(R.id.name, kurz(st?.name ?: e, 26))
        v.setTextViewText(R.id.wert, text(e, st))
        v.setImageViewResource(R.id.symbol, symbol(e, st))
        v.setOnClickPendingIntent(R.id.wurzel, appOeffnen(c, id))
        return v
    }

    private val ZELLEN = listOf(
        Triple(R.id.zelle1, R.id.symbol1, R.id.name1),
        Triple(R.id.zelle2, R.id.symbol2, R.id.name2),
        Triple(R.id.zelle3, R.id.symbol3, R.id.name3),
        Triple(R.id.zelle4, R.id.symbol4, R.id.name4)
    )

    fun szenenAnsicht(c: Context, id: Int, z: Map<String, Zustand>?): RemoteViews {
        val v = RemoteViews(c.packageName, R.layout.widget_szenen)
        val liste = entitaeten(c, id).take(4)
        if (liste.isEmpty() || base(c) == null) {
            v.setViewVisibility(R.id.leer, View.VISIBLE)
            v.setTextViewText(R.id.leer, if (base(c) == null) "Zuerst die App koppeln" else "Antippen und bis zu 4 Knöpfe wählen")
            for ((zelle, _, _) in ZELLEN) v.setViewVisibility(zelle, View.GONE)
            v.setOnClickPendingIntent(R.id.wurzel, if (base(c) == null) appOeffnen(c, id) else einrichten(c, id))
            return v
        }
        v.setViewVisibility(R.id.leer, View.GONE)
        ZELLEN.forEachIndexed { i, (zelle, sym, name) ->
            val e = liste.getOrNull(i)
            if (e == null) {
                v.setViewVisibility(zelle, View.GONE)
                return@forEachIndexed
            }
            val st = z?.get(e)
            val an = st != null && istAn(e, st.s)
            v.setViewVisibility(zelle, View.VISIBLE)
            v.setTextViewText(name, kurz(st?.name ?: e, 12))
            v.setImageViewResource(sym, symbol(e, st))
            v.setInt(zelle, "setBackgroundResource", if (an) R.drawable.bg_zelle_an else R.drawable.bg_zelle)
            v.setInt(sym, "setColorFilter", if (an) 0xFF0B0E14.toInt() else 0xFFFFB878.toInt())
            v.setTextColor(name, if (an) 0xFF0B0E14.toInt() else 0xFFF6F1EA.toInt())
            v.setOnClickPendingIntent(zelle, klick(c, SzenenWidget::class.java, id, i + 1, e))
        }
        return v
    }
}

/** Gemeinsamer Ablauf der drei Widget-Arten */
abstract class ViuWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val p = goAsync()
        Widgets.aktualisieren(c, m, ids, this::class.java) { p.finish() }
    }

    override fun onReceive(c: Context, intent: Intent) {
        if (intent.action == Widgets.AKTION_SCHALTEN) {
            val p = goAsync()
            val e = intent.getStringExtra(Widgets.EXTRA_ENTITAET)
            Widgets.notiz(c, "Tipp empfangen: ${e ?: "ohne Geraet"}")
            if (e == null) p.finish() else Widgets.schalten(c.applicationContext, e) { Widgets.notiz(c, "fertig"); p.finish() }
            return
        }
        super.onReceive(c, intent)
    }

    override fun onDeleted(c: Context, ids: IntArray) {
        val e = Widgets.prefs(c).edit()
        for (id in ids) e.remove("w_$id")
        e.apply()
    }
}

class SchalterWidget : ViuWidget()
class WertWidget : ViuWidget()
class SzenenWidget : ViuWidget()


/** Kurzer Vordergrund-Dienst für Widget-Tipps (Netz sofort verfügbar, endet nach dem Schalten von selbst) */
class WidgetDienst : android.app.Service() {
    override fun onBind(intent: Intent?): android.os.IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("widgets") == null)
                nm.createNotificationChannel(android.app.NotificationChannel("widgets", "Widgets", android.app.NotificationManager.IMPORTANCE_MIN))
            val n = (if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(this, "widgets") else @Suppress("DEPRECATION") android.app.Notification.Builder(this))
                .setSmallIcon(R.drawable.ic_w_schalter).setContentTitle("ViuCore schaltet …").build()
            if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE)
            else if (Build.VERSION.SDK_INT >= 29) startForeground(7, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
            else startForeground(7, n)
        } catch (e: Exception) {
            Widgets.notiz(this, "Vordergrund-Dienst: ${e.javaClass.simpleName}")
        }
        val e = intent?.getStringExtra(Widgets.EXTRA_ENTITAET)
        Widgets.notiz(this, "Tipp empfangen (Dienst): ${e ?: "ohne Geraet"}")
        if (e == null) stopSelf(startId)
        else Widgets.schalten(applicationContext, e) {
            Widgets.notiz(this, "fertig")
            stopSelf(startId)
        }
        return START_NOT_STICKY
    }

    override fun onTimeout(startId: Int) {
        stopSelf(startId)
    }
}
