package app.viucore.display

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlin.math.abs
import kotlin.math.log10

/**
 * Lichtsensor → Helligkeit, Annäherungssensor → Aufwecken.
 * Läuft nur, solange die App im Vordergrund ist (onResume/onPause in MainActivity).
 */
class Sensors(private val a: MainActivity) : SensorEventListener {
    private val sm = a.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val lightSensor: Sensor? = sm.getDefaultSensor(Sensor.TYPE_LIGHT)
    private val proxSensor: Sensor? = sm.getDefaultSensor(Sensor.TYPE_PROXIMITY)

    val hasLight get() = lightSensor != null
    val hasProximity get() = proxSensor != null

    // Helligkeit nach Umgebungslicht
    private var autoOn = false
    private var minPct = 5
    private var maxPct = 100
    private var smooth = -1f
    private var lastSet = -1

    // Aufwecken über den Annäherungssensor
    private var proxOn = false
    private var wasNear = false
    private var running = false

    fun setAuto(on: Boolean, min: Int, max: Int) {
        autoOn = on && hasLight
        minPct = min.coerceIn(1, 100)
        maxPct = max.coerceIn(minPct, 100)
        lastSet = -1
        refresh()
    }

    fun setProximity(on: Boolean) {
        proxOn = on && hasProximity
        refresh()
    }

    /** Sensoren an-/abmelden je nach Einstellung (auch aus onResume/onPause) */
    fun refresh(active: Boolean = true) {
        sm.unregisterListener(this)
        running = false
        if (!active) return
        if (autoOn) lightSensor?.let { sm.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL) }
        if (proxOn) proxSensor?.let { sm.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL) }
        running = autoOn || proxOn
    }

    fun stop() = refresh(false)

    override fun onSensorChanged(e: SensorEvent) {
        when (e.sensor.type) {
            Sensor.TYPE_LIGHT -> if (autoOn) {
                val lux = e.values[0].coerceAtLeast(0f)
                // logarithmisch: 0 lx → min, ~1000 lx (helles Zimmer/Tageslicht) → max
                val t = (log10(lux + 1f) / 3f).coerceIn(0f, 1f)
                val target = minPct + (maxPct - minPct) * t
                smooth = if (smooth < 0) target else smooth + (target - smooth) * 0.25f
                val pct = smooth.toInt()
                if (lastSet < 0 || abs(pct - lastSet) >= 2) {
                    lastSet = pct
                    a.setBrightness(pct)
                }
            }
            Sensor.TYPE_PROXIMITY -> if (proxOn) {
                val near = e.values[0] < (e.sensor.maximumRange.coerceAtMost(5f))
                if (near && !wasNear) a.onMotion()
                wasNear = near
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
}
