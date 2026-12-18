package app.viucore.display

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Handler
import android.os.Looper
import androidx.car.app.CarAppService
import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.Session
import androidx.car.app.constraints.ConstraintManager
import androidx.car.app.model.Action
import androidx.car.app.model.CarColor
import androidx.car.app.model.CarIcon
import androidx.car.app.model.GridItem
import androidx.car.app.model.GridTemplate
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.MessageTemplate
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.car.app.validation.HostValidator
import androidx.core.graphics.drawable.IconCompat
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import org.json.JSONArray
import org.json.JSONObject

/**
 * Android Auto (Car App Library, Kategorie IoT): die in ViuCore gepflegten Favoriten dieses Handys
 * (Verwaltung → Tablets & Handys → Android Auto) als Kachelraster. Nur Vorlagen – keine Texteingabe, Listenlängen nach
 * Vorgabe des Autos (ConstraintManager).
 *
 * Daten wie bei den Widgets: Geräte-Cookie der App, Tls.open (bei HTTPS nur mit der ViuCore-CA, kein Rückfall auf
 * HTTP), GET /api/device/auto für Liste + Zustände, POST /api/call zum Schalten. Freigaben, „Nur anzeigen“,
 * Türschlösser und PIN prüft der Server; die App zeigt dazu nur passende Hinweise.
 */
class ViuCarService : CarAppService() {
    override fun createHostValidator(): HostValidator =
        // Release: nur bekannte Hosts (Android Auto, Desktop Head Unit, Android Automotive) – sonst könnte jede App
        // sich als „Auto“ ausgeben und schalten. Debug-Builds: alle (Tests mit Emulator/DHU).
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) HostValidator.ALLOW_ALL_HOSTS_VALIDATOR
        else HostValidator.Builder(applicationContext).addAllowedHosts(androidx.car.app.R.array.hosts_allowlist_sample).build()

    override fun onCreateSession(): Session = object : Session() {
        override fun onCreateScreen(intent: Intent): Screen = AutoStart(carContext)
    }
}

/** Ein Favorit, wie /api/device/auto ihn liefert */
data class AutoFav(
    val id: String, val name: String, val s: String, val einheit: String, val dc: String, val art: String, val pin: Boolean,
    val ist: Double?, val soll: Double?, val schritt: Double, val min: Double?, val max: Double?, val aktion: String,
    val optionen: List<String>, val position: Int?, val helligkeit: Int?
) {
    val zustand get() = Zustand(s, name, einheit, dc, pin)
}

data class AutoStand(val titel: String, val nurAnzeigen: Boolean, val favs: List<AutoFav>)

/** Laden und Schalten (Hintergrund-Thread), gemeinsam für alle Auto-Ansichten */
object AutoDaten {
    private val main = Handler(Looper.getMainLooper())
    @Volatile var stand: AutoStand? = null
    /** Letzter Fehler: null = ok, sonst kurzer Text für die Fehleransicht */
    @Volatile var fehler: String? = null

    /** Erwarteter Zustand nach dem Antippen, bis der Server ihn bestätigt (max. 20 s) */
    private val vorgabe = java.util.concurrent.ConcurrentHashMap<String, Pair<String, Long>>()

    private fun d(o: JSONObject, k: String): Double? = if (o.isNull(k) || !o.has(k)) null else o.optDouble(k).takeIf { !it.isNaN() }

    fun laden(c: Context, fertig: () -> Unit) {
        Thread {
            val b = Widgets.base(c)
            if (b == null) {
                fehler = "Die ViuCore-App ist noch nicht gekoppelt. Bitte am Handy öffnen und koppeln."
                main.post(fertig)
                return@Thread
            }
            try {
                val con = Widgets.verbindung(c, "$b/api/device/auto")
                val code = con.responseCode
                if (code != 200) {
                    con.disconnect()
                    fehler = if (code == 401) "Nicht gekoppelt – bitte die ViuCore-App am Handy einmal öffnen." else "ViuCore antwortet nicht richtig (HTTP $code)."
                    Widgets.notiz(c, "Auto laden: HTTP $code")
                } else {
                    val j = JSONObject(con.inputStream.bufferedReader().use { it.readText() })
                    con.disconnect()
                    val jetzt = System.currentTimeMillis()
                    val arr = j.optJSONArray("items") ?: JSONArray()
                    val favs = (0 until arr.length()).map { i ->
                        val o = arr.getJSONObject(i)
                        val id = o.optString("id")
                        var s = o.optString("s")
                        vorgabe[id]?.let { (soll, bis) -> if (jetzt > bis || s == soll) vorgabe.remove(id) else s = soll }
                        val opt = o.optJSONArray("optionen")
                        AutoFav(
                            id, o.optString("n", id), s, o.optString("u"), o.optString("dc"), o.optString("art", "wert"), o.optBoolean("pin"),
                            d(o, "ist"), d(o, "soll"), d(o, "schritt") ?: 0.5, d(o, "min"), d(o, "max"), o.optString("aktion"),
                            if (opt == null) emptyList() else (0 until opt.length()).map { opt.optString(it) },
                            d(o, "position")?.toInt(), d(o, "helligkeit")?.toInt()
                        )
                    }
                    stand = AutoStand(j.optString("titel", "ViuCore").ifBlank { "ViuCore" }, j.optBoolean("nurAnzeigen"), favs)
                    fehler = null
                }
            } catch (e: Exception) {
                fehler = "ViuCore nicht erreichbar (${e.javaClass.simpleName})."
                Widgets.notiz(c, "Auto laden: ${e.javaClass.simpleName} ${e.message?.take(60) ?: ""}")
            }
            main.post(fertig)
        }.start()
    }

    /**
     * Dienst aufrufen. erwartet = Zustand, der bis zur Bestätigung angezeigt wird (oder null).
     * ergebnis bekommt null bei Erfolg, sonst einen kurzen Text für einen Hinweis im Auto.
     */
    fun rufen(c: Context, f: AutoFav, domain: String, service: String, data: JSONObject = JSONObject(), erwartet: String? = null, ergebnis: (String?) -> Unit) {
        if (stand?.nurAnzeigen == true) return ergebnis("Dieses Handy darf nur anzeigen")
        if (f.pin) return ergebnis("PIN nötig – bitte am Handy schalten")
        if (f.art == "schloss" || domain == "lock") return ergebnis("Türschlösser sind nur lesbar")
        val b = Widgets.base(c) ?: return ergebnis("Nicht gekoppelt")
        if (erwartet != null) vorgabe[f.id] = erwartet to System.currentTimeMillis() + 20_000
        Thread {
            val body = JSONObject().put("domain", domain).put("service", service)
                .put("target", JSONObject().put("entity_id", f.id)).put("data", data).toString()
            var code = -1
            var grund = ""
            for (versuch in 1..3) {
                try {
                    val con = Widgets.verbindung(c, "$b/api/call")
                    con.requestMethod = "POST"
                    con.doOutput = true
                    con.setRequestProperty("Content-Type", "application/json")
                    con.setRequestProperty("X-ViuCore-Auto", "1")
                    con.outputStream.use { it.write(body.toByteArray()) }
                    code = con.responseCode
                    con.disconnect()
                    break
                } catch (e: Exception) {
                    grund = e.javaClass.simpleName
                    if (versuch < 3) Thread.sleep(800)
                }
            }
            Widgets.notiz(c, "Auto $domain.$service ${f.id}: ${if (code > 0) "HTTP $code" else grund}")
            if (code !in 200..299) vorgabe.remove(f.id)
            val text = when {
                code in 200..299 -> null
                code == 403 -> "Nicht erlaubt oder PIN nötig"
                code == 401 -> "Nicht gekoppelt – App am Handy öffnen"
                code > 0 -> "Fehler ($code)"
                else -> "ViuCore nicht erreichbar"
            }
            main.post { ergebnis(text) }
        }.start()
    }

    // ---------- Darstellung ----------

    fun text(f: AutoFav): String {
        if (f.s == "schaltet") return "schaltet …"
        if (f.s == "unavailable") return "nicht erreichbar"
        return when (f.art) {
            "heizung" -> listOfNotNull(f.ist?.let { grad(it) }, f.soll?.let { "Soll ${grad(it)}" }).joinToString(" · ").ifBlank { Widgets.text(f.id, f.zustand) }
            "auswahl" -> f.s
            "ausloesen" -> "Antippen"
            else -> if (f.id.startsWith("binary_sensor.")) binaer(f) else Widgets.text(f.id, f.zustand)
        }
    }

    private fun binaer(f: AutoFav): String {
        val an = f.s == "on"
        return when (f.dc) {
            "door", "window", "garage_door", "opening" -> if (an) "Offen" else "Geschlossen"
            "motion", "occupancy", "presence" -> if (an) "Erkannt" else "Frei"
            "battery_charging", "plug", "power" -> if (an) "Ja" else "Nein"
            else -> Widgets.text(f.id, f.zustand)
        }
    }

    fun grad(v: Double) = (if (v % 1.0 == 0.0) "%.0f".format(v) else "%.1f".format(v)).replace('.', ',') + " °C"

    fun istAn(f: AutoFav) = when (f.art) {
        "heizung" -> f.aktion == "heating" || (f.aktion.isEmpty() && f.s == "heat")
        "wert" -> f.s == "on"
        else -> Widgets.istAn(f.id, f.s)
    }

    fun symbol(f: AutoFav): Int = when {
        f.art == "heizung" -> R.drawable.ic_w_heizung
        f.dc == "battery" || f.einheit == "%" && (f.id.contains("akku") || f.id.contains("soc") || f.id.contains("battery")) -> R.drawable.ic_w_akku
        else -> Widgets.symbol(f.id, f.zustand)
    }

    fun icon(c: CarContext, f: AutoFav): CarIcon {
        val farbe = if (istAn(f)) CarColor.createCustom(0xFFFFB878.toInt(), 0xFFE08A3C.toInt()) else CarColor.DEFAULT
        return CarIcon.Builder(IconCompat.createWithResource(c, symbol(f))).setTint(farbe).build()
    }

    /** Wie viele Einträge das Auto gerade erlaubt (während der Fahrt oft 6) */
    fun grenze(c: CarContext, art: Int): Int = try {
        if (c.carAppApiLevel >= 2) c.getCarService(ConstraintManager::class.java).getContentLimit(art) else 6
    } catch (e: Exception) {
        6
    }
}

/** Gemeinsam: lädt beim Sichtbarwerden und dann alle 15 Sekunden neu */
abstract class AutoScreen(c: CarContext) : Screen(c) {
    private val h = Handler(Looper.getMainLooper())
    private var aktiv = false
    private val takt = object : Runnable {
        override fun run() {
            if (!aktiv) return
            neuLaden()
            h.postDelayed(this, 15_000)
        }
    }

    init {
        lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onStart(owner: LifecycleOwner) {
                aktiv = true
                h.removeCallbacks(takt)
                h.post(takt)
            }
            override fun onStop(owner: LifecycleOwner) {
                aktiv = false
                h.removeCallbacks(takt)
            }
        })
    }

    fun neuLaden() = AutoDaten.laden(carContext) { if (aktiv) invalidate() }

    /** Nach dem Schalten mehrmals nachladen – Geräte melden ihren neuen Zustand oft erst nach Sekunden */
    fun nachSchalten(fehler: String?) {
        if (fehler != null) CarToast.makeText(carContext, fehler, CarToast.LENGTH_LONG).show()
        invalidate()
        h.postDelayed({ neuLaden() }, 1500)
        h.postDelayed({ neuLaden() }, 5000)
    }

    fun meldung(text: String, titel: String = "ViuCore", zurueck: Boolean = false): Template =
        MessageTemplate.Builder(text)
            .setTitle(titel)
            .setHeaderAction(if (zurueck) Action.BACK else Action.APP_ICON)
            .addAction(Action.Builder().setTitle("Erneut laden").setOnClickListener { neuLaden() }.build())
            .build()
}

/** Startansicht: Kachelraster mit den Favoriten */
class AutoStart(c: CarContext) : AutoScreen(c) {
    override fun onGetTemplate(): Template {
        val st = AutoDaten.stand
        val fehler = AutoDaten.fehler
        if (st == null) {
            if (fehler != null) return meldung(fehler)
            return GridTemplate.Builder().setTitle("ViuCore").setHeaderAction(Action.APP_ICON).setLoading(true).build()
        }
        if (st.favs.isEmpty())
            return meldung("Noch keine Favoriten. In der ViuCore-Verwaltung unter Tablets & Handys → dieses Handy → Android Auto Geräte auswählen.", st.titel)
        val liste = ItemList.Builder()
        val max = AutoDaten.grenze(carContext, ConstraintManager.CONTENT_LIMIT_TYPE_GRID)
        for (f in st.favs.take(max)) {
            liste.addItem(
                GridItem.Builder()
                    .setTitle(f.name)
                    .setText(AutoDaten.text(f))
                    .setImage(AutoDaten.icon(carContext, f), GridItem.IMAGE_TYPE_ICON)
                    .setOnClickListener { tippen(f) }
                    .build()
            )
        }
        return GridTemplate.Builder()
            .setTitle(st.titel + if (fehler != null) " (offline)" else "")
            .setHeaderAction(Action.APP_ICON)
            .setSingleList(liste.build())
            .build()
    }

    private fun tippen(f: AutoFav) {
        val st = AutoDaten.stand
        // Direkt schalten nur Einfaches; alles andere (Tor, Heizung, Auswahl, Schloss, Werte) über die Detailansicht
        val direkt = (f.art == "schalten" || f.art == "ausloesen") && st?.nurAnzeigen != true && !f.pin && f.s != "unavailable"
        if (!direkt) {
            screenManager.push(AutoDetail(carContext, f.id))
            return
        }
        val domain = f.id.substringBefore('.')
        if (f.art == "ausloesen") {
            val service = if (domain == "scene" || domain == "script") "turn_on" else "press"
            AutoDaten.rufen(carContext, f, domain, service) { e ->
                if (e == null) CarToast.makeText(carContext, "${f.name} ausgelöst", CarToast.LENGTH_SHORT).show()
                nachSchalten(e)
            }
            return
        }
        val erwartet = if (f.s == "on" || f.s == "off") (if (f.s == "on") "off" else "on") else "schaltet"
        AutoDaten.rufen(carContext, f, domain, "toggle", erwartet = erwartet) { e -> nachSchalten(e) }
        // sofort anzeigen, dass der Tipp angekommen ist
        AutoDaten.stand = st?.copy(favs = st.favs.map { if (it.id == f.id) it.copy(s = erwartet) else it })
        invalidate()
    }
}

/** Kurze Detailansicht: Zustand und höchstens zwei Knöpfe (bzw. Optionsliste bei Auswahlen) */
class AutoDetail(c: CarContext, private val id: String) : AutoScreen(c) {
    override fun onGetTemplate(): Template {
        val st = AutoDaten.stand
        val f = st?.favs?.firstOrNull { it.id == id } ?: return meldung("Gerät nicht mehr in den Favoriten.", zurueck = true)
        val darf = !st.nurAnzeigen && !f.pin && f.s != "unavailable"
        val hinweis = when {
            f.art == "schloss" -> "Türschlösser sind in ViuCore nur lesbar."
            st.nurAnzeigen -> "Dieses Handy darf nur anzeigen."
            f.pin -> "PIN-geschützt – bitte am Handy schalten."
            else -> null
        }

        if (f.art == "auswahl" && darf && f.optionen.isNotEmpty()) {
            val liste = ItemList.Builder()
            val max = AutoDaten.grenze(carContext, ConstraintManager.CONTENT_LIMIT_TYPE_LIST)
            for (o in f.optionen.take(max)) {
                val r = Row.Builder().setTitle(o)
                if (o == f.s) r.addText("Aktiv")
                r.setOnClickListener {
                    if (o == f.s) return@setOnClickListener
                    AutoDaten.rufen(carContext, f, f.id.substringBefore('.'), "select_option", JSONObject().put("option", o), erwartet = o) { e -> nachSchalten(e) }
                    AutoDaten.stand = st.copy(favs = st.favs.map { if (it.id == f.id) it.copy(s = o) else it })
                    invalidate()
                }
                liste.addItem(r.build())
            }
            return ListTemplate.Builder().setTitle(f.name).setHeaderAction(Action.BACK).setSingleList(liste.build()).build()
        }

        val pane = Pane.Builder()
        pane.addRow(Row.Builder().setTitle(AutoDaten.text(f)).addText(hinweis ?: zeile(f)).build())
        when (f.art) {
            "heizung" -> {
                f.ist?.let { pane.addRow(Row.Builder().setTitle("Ist").addText(AutoDaten.grad(it)).build()) }
                f.soll?.let { pane.addRow(Row.Builder().setTitle("Soll").addText(AutoDaten.grad(it)).build()) }
                if (darf && f.soll != null) {
                    for (richtung in listOf(-1, 1)) {
                        val schritt = if (f.schritt > 0) f.schritt else 0.5
                        var ziel = f.soll + richtung * schritt
                        f.min?.let { ziel = maxOf(ziel, it) }
                        f.max?.let { ziel = minOf(ziel, it) }
                        pane.addAction(Action.Builder().setTitle((if (richtung < 0) "− " else "+ ") + AutoDaten.grad(schritt).removeSuffix(" °C") + " °").setOnClickListener {
                            AutoDaten.rufen(carContext, f, "climate", "set_temperature", JSONObject().put("temperature", ziel)) { e -> nachSchalten(e) }
                            AutoDaten.stand = st.copy(favs = st.favs.map { if (it.id == f.id) it.copy(soll = ziel) else it })
                            invalidate()
                        }.build())
                    }
                }
            }
            "tor" -> {
                f.position?.let { pane.addRow(Row.Builder().setTitle("Position").addText("$it %").build()) }
                if (darf) {
                    val zu = f.s == "closed" || f.s == "closing"
                    pane.addAction(Action.Builder().setTitle(if (zu) "Öffnen" else "Schließen").setOnClickListener {
                        AutoDaten.rufen(carContext, f, "cover", if (zu) "open_cover" else "close_cover", erwartet = if (zu) "opening" else "closing") { e -> nachSchalten(e) }
                    }.build())
                    if (f.s == "opening" || f.s == "closing")
                        pane.addAction(Action.Builder().setTitle("Stopp").setOnClickListener {
                            AutoDaten.rufen(carContext, f, "cover", "stop_cover") { e -> nachSchalten(e) }
                        }.build())
                }
            }
            "schalten" -> {
                f.helligkeit?.let { pane.addRow(Row.Builder().setTitle("Helligkeit").addText("$it %").build()) }
                if (darf) pane.addAction(Action.Builder().setTitle(if (AutoDaten.istAn(f)) "Ausschalten" else "Einschalten").setOnClickListener {
                    AutoDaten.rufen(carContext, f, f.id.substringBefore('.'), "toggle") { e -> nachSchalten(e) }
                }.build())
            }
            "ausloesen" -> if (darf) pane.addAction(Action.Builder().setTitle("Auslösen").setOnClickListener {
                val d = f.id.substringBefore('.')
                AutoDaten.rufen(carContext, f, d, if (d == "scene" || d == "script") "turn_on" else "press") { e -> nachSchalten(e) }
            }.build())
        }
        return PaneTemplate.Builder(pane.build()).setTitle(f.name).setHeaderAction(Action.BACK).build()
    }

    private fun zeile(f: AutoFav): String = when (f.art) {
        "tor" -> if (f.dc == "garage" || f.dc == "gate") "Tor" else "Rollo / Abdeckung"
        "heizung" -> when (f.aktion) { "heating" -> "Heizt"; "idle" -> "Bereit"; "off" -> "Aus"; else -> f.s }
        "auswahl" -> "Auswahl"
        else -> f.id
    }
}
