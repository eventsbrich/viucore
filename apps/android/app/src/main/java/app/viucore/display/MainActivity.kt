package app.viucore.display

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.net.http.SslError
import android.webkit.CookieManager
import android.webkit.SslErrorHandler
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import kotlin.concurrent.thread
import kotlin.math.abs

/**
 * Vollbild-WebView mit der ViuCore-Kiosk-Seite (/d).
 * Die Seite steuert über die Brücke „ViuCoreApp“ Helligkeit, Bildschirm aus/an und Updates.
 * Menü: 3 Sekunden in die linke obere Ecke drücken.
 */
class MainActivity : Activity() {
    lateinit var web: WebView
    lateinit var prefs: SharedPreferences
    lateinit var sensors: Sensors
    lateinit var motion: Motion
    lateinit var voice: VoiceStream
    private var voiceOn = false
    private var motionMode = "aus"
    private var motionSens = 2
    val main = Handler(Looper.getMainLooper())

    @Volatile
    var pageUrl: String = ""

    private var cpuLock: PowerManager.WakeLock? = null
    private val retry = Runnable { start() }
    private var pruefung = 0
    private val menuRunnable = Runnable { showMenu() }
    private var downX = 0f
    private var downY = 0f

    val base: String? get() = prefs.getString(KEY_BASE, null)

    /** Handy (kleinste Bildschirmseite unter 600 dp): normale App statt Wand-Kiosk, Android-Widgets */
    val handy: Boolean get() = istHandy(this)

    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instance = this
        prefs = getSharedPreferences("viucore", MODE_PRIVATE)
        sensors = Sensors(this)
        motion = Motion(this)
        voice = VoiceStream(this)
        if (!handy) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (handy) {
            // Handy: kein Sperrbildschirm-Umgehen, kein Dauer-an
        } else if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            )
        }
        web = WebView(this)
        web.setBackgroundColor(Color.BLACK)
        setContentView(web)
        // Handy: Android 15+ zeichnet Apps bis an den Rand (unter Status- und Navigationsleiste) –
        // Platz für die Systemleisten lassen, damit nichts darunter verschwindet
        if (handy) web.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(b.left, b.top, b.right, b.bottom)
            } else {
                @Suppress("DEPRECATION")
                v.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
        setupWebView()
        start()
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface", "AddJavascriptInterface")
    private fun setupWebView() {
        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.cacheMode = WebSettings.LOAD_DEFAULT
        s.userAgentString = s.userAgentString + " ViuCoreDisplay/" + BuildConfig.VERSION_NAME
        CookieManager.getInstance().setAcceptCookie(true)
        web.addJavascriptInterface(Bridge(this), "ViuCoreApp")
        web.webViewClient = object : WebViewClient() {
            // Nur ViuCore selbst und die eingebauten Seiten – alles andere bleibt draußen
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                return !allowed(url)
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                pageUrl = url ?: ""
            }

            override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                pageUrl = url ?: ""
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                pageUrl = url ?: ""
                CookieManager.getInstance().flush()
                // Cookie für die Startbildschirm-Widgets merken (dort ist CookieManager nicht verlässlich)
                Widgets.keksMerken(this@MainActivity)
                // Kiosk-Seite geladen → nachsehen, ob ViuCore HTTPS anbietet (höchstens alle 10 min)
                if (url != null && allowed(url) && !url.startsWith(ASSET)) Tls.check(this@MainActivity)
            }

            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                if (request?.isForMainFrame != true || request.url.toString().startsWith(ASSET)) return
                // HTTPS nicht erreichbar → zurück auf HTTP, sonst Offline-Seite
                if (!Tls.fallback(this@MainActivity)) showOffline()
            }

            // Zertifikat der eigenen ViuCore-CA annehmen, alles andere ablehnen
            override fun onReceivedSslError(view: WebView?, handler: SslErrorHandler?, error: SslError?) {
                if (error != null && Tls.trusted(this@MainActivity, error)) {
                    handler?.proceed()
                    return
                }
                handler?.cancel()
                if (error?.url?.let { allowed(it) } == true) main.post { if (!Tls.fallback(this@MainActivity)) showOffline() }
            }
        }
    }

    fun allowed(url: String): Boolean {
        if (url.startsWith(ASSET)) return true
        val b = base ?: return false
        return sameOrigin(url, b)
    }

    /** Ohne Server: Einrichtung (Suche im Netz). Sonst: Kiosk-Seite. */
    fun start() {
        main.removeCallbacks(retry)
        val b = base
        if (b != null && handy && hatEinkauf()) {
            erreichbarDannLaden(b)
            return
        }
        web.loadUrl(if (b == null) "${ASSET}setup.html" else "$b/d")
    }

    /** Steht noch etwas auf dem gespeicherten Einkaufszettel? */
    private fun hatEinkauf(): Boolean = try {
        val l = JSONArray(prefs.getString(KEY_EINKAUF, "[]"))
        (0 until l.length()).any { !l.getJSONObject(it).optBoolean("weg") }
    } catch (e: Exception) {
        false
    }

    /**
     * Unterwegs (Supermarkt) ist ViuCore nicht erreichbar, und die WebView wartet darauf sehr lange.
     * Mit Einkaufszettel deshalb erst kurz nachsehen; ohne Antwort kommt gleich die Offline-Seite mit dem Zettel.
     */
    private fun erreichbarDannLaden(b: String) {
        val nr = ++pruefung
        thread {
            val da = try {
                val c = Widgets.verbindung(applicationContext, "$b/api/health")
                try {
                    c.responseCode == 200
                } finally {
                    c.disconnect()
                }
            } catch (e: Exception) {
                false
            }
            main.post {
                if (nr != pruefung || isFinishing || isDestroyed || base != b) return@post
                if (da) web.loadUrl("$b/d") else showOffline(behalten = true)
            }
        }
    }

    /** behalten: schon sichtbare Offline-Seite nicht neu laden (sonst geht Getipptes verloren) */
    private fun showOffline(behalten: Boolean = false) {
        if (!behalten || !pageUrl.startsWith("${ASSET}offline.html")) web.loadUrl("${ASSET}offline.html")
        main.removeCallbacks(retry)
        main.postDelayed(retry, 15_000)
    }

    fun saveBase(b: String) {
        prefs.edit().putString(KEY_BASE, b).apply()
        start()
        Widgets.alleAktualisieren(this)
    }

    fun resetServer() {
        Tls.reset(this)
        prefs.edit().remove(KEY_BASE).remove(KEY_EINKAUF).apply()
        start()
    }

    /** Update scheitert, weil das Gerät Installationen außerhalb des Stores blockiert (z. B. Samsung „Automatischer Blocker“) */
    fun updateBlockiert(meldung: String) {
        AlertDialog.Builder(this)
            .setTitle("Update blockiert")
            .setMessage(
                "Android hat das Update verhindert:\n„$meldung“\n\n" +
                    "Auf Samsung-Geräten ist das meist der „Automatische Blocker“:\n" +
                    "Einstellungen → Sicherheit und Datenschutz → Automatischer Blocker → aus.\n\n" +
                    "Danach das Update erneut starten (Verwaltung → Tablets & Handys) – den Blocker kannst du anschließend wieder einschalten."
            )
            .setPositiveButton("Einstellungen öffnen") { _, _ -> openSettings(Settings.ACTION_SECURITY_SETTINGS) }
            .setNegativeButton("OK", null)
            .show()
    }

    fun toast(msg: String) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
    }

    // ---------- Bildschirm ----------

    /** Helligkeit nur für diese App: 0–100 %, -1 = Systemeinstellung */
    fun setBrightness(pct: Int) {
        val lp = window.attributes
        lp.screenBrightness = if (pct < 0) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE else pct.coerceIn(0, 100) / 100f
        window.attributes = lp
    }

    private val adminComponent get() = ComponentName(this, AdminReceiver::class.java)
    private val dpm get() = getSystemService(DEVICE_POLICY_SERVICE) as DevicePolicyManager

    fun isAdmin(): Boolean = dpm.isAdminActive(adminComponent)

    fun requestAdmin() {
        if (isAdmin()) {
            toast("Bildschirm-Aus ist bereits erlaubt")
            return
        }
        val i = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
            .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
            .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Damit ViuCore den Bildschirm nachts ausschalten kann.")
        try {
            startActivity(i)
        } catch (e: Exception) {
            toast("Auf diesem Gerät nicht möglich")
        }
    }

    /** Bildschirm wirklich aus (braucht Geräteadministrator). Weckt optional zur Zeit wakeAt wieder. */
    fun screenOff(wakeAt: Long): Boolean {
        if (wakeAt > System.currentTimeMillis()) Alarms.scheduleWake(this, wakeAt)
        if (!isAdmin()) return false
        holdCpu()
        dpm.lockNow()
        return true
    }

    fun screenOn() {
        Alarms.cancelWake(this)
        Alarms.wakeScreen(this)
    }

    // ---------- Aufwecken bei Annäherung ----------

    fun hasCameraPermission(): Boolean = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    fun setMotionWake(mode: String, sens: Int) {
        motionMode = mode
        motionSens = sens
        sensors.setProximity(mode == "nah")
        if (mode == "kamera") {
            if (hasCameraPermission()) motion.start(sens) else requestPermissions(arrayOf(Manifest.permission.CAMERA), REQ_CAMERA)
        } else motion.stop()
    }

    fun hasMicPermission(): Boolean = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    fun setVoice(on: Boolean) {
        voiceOn = on
        if (!on) voice.stop()
        else if (hasMicPermission()) voice.start() else requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_MIC)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_MIC && grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED && voiceOn) voice.start()
        if (requestCode == REQ_CAMERA && grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED && motionMode == "kamera") motion.start(motionSens)
    }

    /** Bewegung oder Nähe erkannt → die Seite entscheidet (Bildschirmschoner/Nacht verlassen) */
    fun onMotion() {
        try {
            web.evaluateJavascript("window.dispatchEvent(new Event('viucore-motion'))", null)
        } catch (e: Exception) {
        }
    }

    // Solange der Bildschirm aus ist, bleibt die Verbindung zu ViuCore offen (Befehl „Bildschirm an“)
    private fun holdCpu() {
        if (cpuLock?.isHeld == true) return
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        val lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "viucore:verbindung")
        lock.acquire(12 * 3600_000L)
        cpuLock = lock
    }

    private fun releaseCpu() {
        cpuLock?.let { if (it.isHeld) it.release() }
        cpuLock = null
    }

    fun infoJson(): String {
        val bat = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = bat?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = bat?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val plugged = (bat?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
        return JSONObject()
            .put("app", "viucore-display")
            .put("version", BuildConfig.VERSION_NAME)
            .put("versionCode", BuildConfig.VERSION_CODE)
            .put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
            .put("android", Build.VERSION.RELEASE)
            .put("battery", if (level >= 0 && scale > 0) level * 100 / scale else -1)
            .put("charging", plugged)
            .put("screenOff", isAdmin())
            .put("light", sensors.hasLight)
            .put("proximity", sensors.hasProximity)
            .put("camera", motion.hasCamera)
            .put("mic", voice.hasMic)
            .put("handy", handy)
            .toString()
    }

    // ---------- Menü (3 s in die linke obere Ecke drücken) ----------

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        val corner = 90 * resources.displayMetrics.density
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> if (ev.x < corner && ev.y < corner) {
                downX = ev.x
                downY = ev.y
                main.postDelayed(menuRunnable, 3000)
            }
            MotionEvent.ACTION_MOVE -> if (abs(ev.x - downX) > 40 || abs(ev.y - downY) > 40) main.removeCallbacks(menuRunnable)
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> main.removeCallbacks(menuRunnable)
        }
        return super.dispatchTouchEvent(ev)
    }

    fun showMenu() {
        val items = arrayOf(
            "Neu laden",
            "Server ändern",
            "Bildschirm-Aus erlauben",
            "Zertifikat für den Browser installieren",
            "Widget-Protokoll anzeigen",
            "Zertifikat prüfen",
            "Als Startbildschirm-App wählen",
            "Android-Einstellungen",
            "App beenden"
        )
        AlertDialog.Builder(this)
            .setTitle("ViuCore Display ${BuildConfig.VERSION_NAME} · ${if (Tls.active(this)) "HTTPS" else "HTTP"}")
            .setItems(items) { _, which ->
                when (which) {
                    0 -> start()
                    1 -> resetServer()
                    2 -> requestAdmin()
                    3 -> Tls.installieren(this)
                    4 -> AlertDialog.Builder(this).setTitle("Widget-Protokoll").setMessage(Widgets.tagebuch(this).lines().takeLast(40).joinToString("\n")).setPositiveButton("OK", null).show()
                    5 -> AlertDialog.Builder(this).setTitle("Zertifikat prüfen").setMessage(
                        Tls.fingerabdruck(this)?.let { "Die App vertraut dieser ViuCore-CA:\n\n$it …\n\nVergleiche den Anfang mit Verwaltung → HTTPS (SHA-256-Fingerabdruck). Stimmt er nicht überein: Menü → Server ändern und neu koppeln." }
                            ?: "Noch keine sichere Verbindung (HTTPS) – die App nutzt HTTP."
                    ).setPositiveButton("OK", null).show()
                    6 -> openSettings(Settings.ACTION_HOME_SETTINGS)
                    7 -> openSettings(Settings.ACTION_SETTINGS)
                    8 -> finishAndRemoveTask()
                }
            }
            .setNegativeButton("Abbrechen", null)
            .show()
    }

    private fun openSettings(action: String) {
        try {
            startActivity(Intent(action))
        } catch (e: Exception) {
            toast("Auf diesem Gerät nicht verfügbar")
        }
    }

    // ---------- Lebenszyklus ----------

    override fun onResume() {
        super.onResume()
        releaseCpu()
        if (!handy) immersive()
        // Widgets auf dem Startbildschirm auffrischen, sobald die App im Vordergrund ist
        Widgets.alleAktualisieren(this)
        sensors.refresh()
        if (motionMode == "kamera") motion.start(motionSens)
        if (voiceOn) voice.start()
    }

    override fun onPause() {
        // Sensoren und Kamera nur im Vordergrund (spart Strom, Kamera wird frei)
        sensors.stop()
        motion.stop()
        voice.stop()
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && !handy) immersive()
    }

    @Deprecated("Kiosk: Zurück-Taste hat keine Wirkung")
    @Suppress("DEPRECATION", "MissingSuperCall")
    override fun onBackPressed() {
        // Tablet (Kiosk): absichtlich ohne Wirkung. Handy: zurück im Verlauf, sonst App in den Hintergrund
        if (!handy) return
        if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
    }

    override fun onDestroy() {
        releaseCpu()
        sensors.stop()
        motion.stop()
        voice.stop()
        if (instance === this) instance = null
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                    View.SYSTEM_UI_FLAG_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                    View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
                    View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                )
        }
    }

    companion object {
        @SuppressLint("StaticFieldLeak")
        var instance: MainActivity? = null
        private const val REQ_CAMERA = 7
        private const val REQ_MIC = 8
    }
}
