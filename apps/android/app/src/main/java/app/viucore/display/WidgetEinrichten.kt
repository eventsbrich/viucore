package app.viucore.display

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.CookieManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray

/**
 * Auswahl beim Hinzufügen eines Widgets: Geräte, die auf den Seiten dieses Geräts vorkommen.
 * Schalter: ein schaltbares Gerät · Wert: ein beliebiger Wert · Szenen-Leiste: bis zu 4 schaltbare Einträge.
 * Gestaltung im ViuCore-Stil (Karten mit Symbol, Auswahl mit Nummer), Abstände für Status- und Navigationsleiste
 * (Android 15 zeichnet Apps randlos – ohne Abstand lagen Titel und „Fertig“ unter den Systemleisten).
 */
class WidgetEinrichten : Activity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private data class Eintrag(val id: String, val name: String, val schaltbar: Boolean, val wert: String)

    private val NACHT = Color.parseColor("#0B0E14")
    private val KARTE = Color.parseColor("#151A24")
    private val LINIE = Color.parseColor("#232A38")
    private val TEXT = Color.parseColor("#F6F1EA")
    private val LEISE = Color.parseColor("#99F6F1EA")
    private val AKZENT = Color.parseColor("#FFB878")
    private val MINZE = Color.parseColor("#8FF0C4")

    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics)
    private fun dpi(v: Int) = dp(v.toFloat()).toInt()
    private fun rund(farbe: Int, radius: Float, rand: Int = 0, randFarbe: Int = 0) = GradientDrawable().apply {
        setColor(farbe)
        cornerRadius = dp(radius)
        if (rand > 0) setStroke(dpi(rand), randFarbe)
    }
    private fun tippbar(farbe: Int, radius: Float, rand: Int = 0, randFarbe: Int = 0) =
        RippleDrawable(ColorStateList.valueOf(Color.parseColor("#33FFFFFF")), rund(farbe, radius, rand, randFarbe), rund(Color.WHITE, radius))

    private val gewaehlt = mutableListOf<String>() // Reihenfolge = Reihenfolge der Knöpfe
    private var szenen = false
    private var wert = false
    private lateinit var listeBox: LinearLayout
    private lateinit var fertig: TextView
    private var auswahl: List<Eintrag> = emptyList()
    private var suche = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        widgetId = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()

        val art = AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId)?.provider?.className ?: ""
        szenen = art.endsWith("SzenenWidget")
        wert = art.endsWith("WertWidget")
        @Suppress("DEPRECATION")
        window.statusBarColor = NACHT
        @Suppress("DEPRECATION")
        window.navigationBarColor = NACHT

        val wurzel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(NACHT)
        }
        // Kopf
        val kopf = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dpi(20), dpi(16), dpi(20), dpi(8))
        }
        kopf.addView(TextView(this).apply {
            text = "VIUCORE · WIDGET"
            textSize = 12f
            letterSpacing = 0.14f
            setTextColor(AKZENT)
            typeface = Typeface.DEFAULT_BOLD
        })
        kopf.addView(TextView(this).apply {
            text = if (szenen) "Knöpfe für die Leiste" else if (wert) "Wert anzeigen" else "Gerät für den Schalter"
            textSize = 26f
            setTextColor(TEXT)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setPadding(0, dpi(4), 0, dpi(4))
        })
        val hinweis = TextView(this).apply {
            text = "Lade Geräte von ViuCore …"
            textSize = 14f
            setTextColor(LEISE)
        }
        kopf.addView(hinweis)
        val sucheFeld = EditText(this).apply {
            hint = "Suchen …"
            textSize = 15f
            setTextColor(TEXT)
            setHintTextColor(LEISE)
            background = rund(KARTE, 14f, 1, LINIE)
            setPadding(dpi(14), dpi(10), dpi(14), dpi(10))
            isSingleLine = true
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dpi(14) }
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun afterTextChanged(s: Editable?) {
                    suche = s?.toString()?.trim()?.lowercase() ?: ""
                    zeichnen()
                }
            })
        }
        kopf.addView(sucheFeld)
        wurzel.addView(kopf)

        // Liste
        listeBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dpi(16), dpi(8), dpi(16), dpi(16))
        }
        val scroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            isVerticalScrollBarEnabled = false
            addView(listeBox)
        }
        wurzel.addView(scroll)

        // Fußleiste mit „Fertig“ (nur Szenen-Leiste)
        val fuss = FrameLayout(this).apply {
            setPadding(dpi(16), dpi(10), dpi(16), dpi(14))
            setBackgroundColor(NACHT)
            visibility = if (szenen) View.VISIBLE else View.GONE
        }
        fertig = TextView(this).apply {
            gravity = Gravity.CENTER
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            minHeight = dpi(54)
            setOnClickListener { if (gewaehlt.isNotEmpty()) abschliessen(gewaehlt.toList()) }
        }
        fuss.addView(fertig, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        wurzel.addView(fuss)
        fertigZeigen()
        setContentView(wurzel)

        // Platz für Statusleiste (oben) und Navigationsleiste (unten) – auch bei randloser Darstellung
        wurzel.setOnApplyWindowInsetsListener { v, ins ->
            val oben: Int
            val unten: Int
            if (Build.VERSION.SDK_INT >= 30) {
                val i = ins.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                oben = i.top
                unten = i.bottom
            } else {
                @Suppress("DEPRECATION")
                oben = ins.systemWindowInsetTop
                @Suppress("DEPRECATION")
                unten = ins.systemWindowInsetBottom
            }
            v.setPadding(0, oben, 0, unten)
            ins
        }
        wurzel.requestApplyInsets()

        val base = Widgets.base(this)
        if (base == null) {
            hinweis.text = "Die App ist noch nicht mit ViuCore gekoppelt. Bitte zuerst die App öffnen und koppeln."
            return
        }
        Thread {
            val eintraege = try {
                val c = Tls.open(this, "$base/api/device/widget/liste")
                c.connectTimeout = 5000
                c.readTimeout = 8000
                (Widgets.keks(this) ?: CookieManager.getInstance().getCookie(base))?.let { c.setRequestProperty("Cookie", it) }
                if (c.responseCode != 200) null
                else {
                    val a = JSONArray(c.inputStream.bufferedReader().use { it.readText() })
                    (0 until a.length()).map { i ->
                        val o = a.getJSONObject(i)
                        Eintrag(o.getString("id"), o.getString("name"), o.optBoolean("schaltbar"), (o.optString("s") + " " + o.optString("u")).trim())
                    }
                }
            } catch (e: Exception) {
                null
            }
            runOnUiThread {
                if (eintraege == null) {
                    hinweis.text = "ViuCore ist nicht erreichbar oder dieses Gerät ist nicht freigegeben."
                    return@runOnUiThread
                }
                auswahl = if (wert) eintraege else eintraege.filter { it.schaltbar }
                if (auswahl.isEmpty()) {
                    hinweis.text = "Auf den Seiten dieses Geräts gibt es nichts Passendes. Seiten in der Verwaltung zuweisen."
                    return@runOnUiThread
                }
                hinweis.text = if (szenen) "Bis zu 4 antippen – die Reihenfolge wird zur Reihenfolge der Knöpfe." else "Antippen zum Auswählen."
                if (auswahl.size > 8) sucheFeld.visibility = View.VISIBLE
                zeichnen()
            }
        }.start()
    }

    /** Liste (gefiltert) neu aufbauen */
    private fun zeichnen() {
        listeBox.removeAllViews()
        val sichtbar = auswahl.filter { suche.isEmpty() || it.name.lowercase().contains(suche) || it.id.contains(suche) }
        if (sichtbar.isEmpty() && auswahl.isNotEmpty()) {
            listeBox.addView(TextView(this).apply {
                text = "Nichts gefunden."
                setTextColor(LEISE)
                setPadding(dpi(6), dpi(12), dpi(6), dpi(12))
            })
        }
        for (e in sichtbar) listeBox.addView(karte(e))
    }

    private fun karte(e: Eintrag): View {
        val nr = gewaehlt.indexOf(e.id) + 1
        val an = nr > 0
        val zeile = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dpi(14), dpi(12), dpi(14), dpi(12))
            background = tippbar(if (an) Color.parseColor("#1B2A26") else KARTE, 18f, if (an) 2 else 1, if (an) MINZE else LINIE)
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dpi(10) }
            isClickable = true
            setOnClickListener { tippen(e) }
        }
        // Symbol im runden Feld
        val symbolBox = FrameLayout(this).apply { background = rund(Color.parseColor("#26FFB878"), 14f) }
        symbolBox.addView(ImageView(this).apply {
            setImageResource(Widgets.symbol(e.id, null))
            setColorFilter(AKZENT)
        }, FrameLayout.LayoutParams(dpi(24), dpi(24), Gravity.CENTER))
        zeile.addView(symbolBox, LinearLayout.LayoutParams(dpi(46), dpi(46)))
        // Name und Kennung bzw. aktueller Wert
        val texte = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dpi(14), 0, dpi(10), 0)
        }
        texte.addView(TextView(this).apply {
            text = e.name
            textSize = 17f
            setTextColor(TEXT)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            maxLines = 2
        })
        texte.addView(TextView(this).apply {
            text = if (wert && e.wert.isNotBlank()) e.wert else e.id
            textSize = 13f
            setTextColor(LEISE)
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.MIDDLE
        })
        zeile.addView(texte, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        // rechts: Nummer (Szenen-Leiste) bzw. Pfeil
        if (szenen) {
            zeile.addView(TextView(this).apply {
                text = if (an) nr.toString() else ""
                gravity = Gravity.CENTER
                textSize = 15f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(NACHT)
                background = if (an) rund(MINZE, 99f) else rund(Color.TRANSPARENT, 99f, 2, Color.parseColor("#55F6F1EA"))
            }, LinearLayout.LayoutParams(dpi(30), dpi(30)))
        } else {
            zeile.addView(TextView(this).apply {
                text = "›"
                textSize = 26f
                setTextColor(LEISE)
            })
        }
        return zeile
    }

    private fun tippen(e: Eintrag) {
        if (!szenen) return abschliessen(listOf(e.id))
        if (gewaehlt.contains(e.id)) gewaehlt.remove(e.id)
        else if (gewaehlt.size >= 4) Toast.makeText(this, "Höchstens 4 Knöpfe – erst einen anderen abwählen", Toast.LENGTH_SHORT).show()
        else gewaehlt.add(e.id)
        zeichnen()
        fertigZeigen()
    }

    private fun fertigZeigen() {
        val ok = gewaehlt.isNotEmpty()
        fertig.text = if (ok) "Fertig · ${gewaehlt.size} von 4" else "Mindestens einen wählen"
        fertig.setTextColor(if (ok) NACHT else LEISE)
        fertig.background = if (ok) tippbar(MINZE, 16f) else rund(KARTE, 16f, 1, LINIE)
        fertig.isEnabled = ok
    }

    private fun abschliessen(ids: List<String>) {
        Widgets.speichern(this, widgetId, ids)
        val m = AppWidgetManager.getInstance(this)
        val art = m.getAppWidgetInfo(widgetId)?.provider?.className ?: ""
        val klasse = when {
            art.endsWith("SzenenWidget") -> SzenenWidget::class.java
            art.endsWith("WertWidget") -> WertWidget::class.java
            else -> SchalterWidget::class.java
        }
        Widgets.aktualisieren(this, m, intArrayOf(widgetId), klasse)
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
        finish()
    }
}
