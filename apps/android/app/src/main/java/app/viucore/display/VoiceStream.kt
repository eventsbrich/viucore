package app.viucore.display

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.webkit.CookieManager
import java.net.HttpURLConnection
import java.net.URL

/**
 * Sprachsteuerung: Mikrofon (16 kHz, 16 bit, mono) in Stücken von ~320 ms an ViuCore schicken (/api/sprache).
 * ViuCore reicht es an die Sprach-Pipeline von Home Assistant weiter (Aktivierungswort, Erkennung, Antwort).
 * Läuft nur im Vordergrund und nur, wenn die Sprachsteuerung für dieses Tablet eingeschaltet ist.
 */
class VoiceStream(private val a: MainActivity) {
    @Volatile private var running = false
    private var thread: Thread? = null

    val hasMic: Boolean get() = a.packageManager.hasSystemFeature("android.hardware.microphone")

    @SuppressLint("MissingPermission")
    fun start() {
        if (running || !a.hasMicPermission()) return
        val base = a.base ?: return
        running = true
        thread = Thread {
            val rate = 16000
            val min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val rec = try {
                AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, 32000))
            } catch (e: Exception) {
                null
            }
            if (rec == null || rec.state != AudioRecord.STATE_INITIALIZED) {
                running = false
                return@Thread
            }
            val chunk = ByteArray(10240) // 320 ms
            var pauseUntil = 0L
            try {
                rec.startRecording()
                while (running) {
                    var n = 0
                    while (n < chunk.size && running) {
                        val r = rec.read(chunk, n, chunk.size - n)
                        if (r <= 0) break
                        n += r
                    }
                    if (!running || n <= 0) continue
                    if (System.currentTimeMillis() < pauseUntil) continue
                    val code = post(base, chunk, n)
                    // Sprachsteuerung aus oder Tablet nicht berechtigt → eine Weile Ruhe
                    if (code == 403 || code == 401) pauseUntil = System.currentTimeMillis() + 30_000
                    else if (code < 0) pauseUntil = System.currentTimeMillis() + 5_000
                }
            } catch (e: Exception) {
            } finally {
                try { rec.stop() } catch (e: Exception) {}
                rec.release()
            }
        }.also { it.name = "viucore-voice"; it.start() }
    }

    private fun post(base: String, data: ByteArray, len: Int): Int {
        return try {
            val c = Tls.open(a, "$base/api/sprache")
            c.requestMethod = "POST"
            c.doOutput = true
            c.connectTimeout = 4000
            c.readTimeout = 6000
            c.setFixedLengthStreamingMode(len)
            c.setRequestProperty("Content-Type", "application/octet-stream")
            CookieManager.getInstance().getCookie(base)?.let { c.setRequestProperty("Cookie", it) }
            c.outputStream.use { it.write(data, 0, len) }
            val code = c.responseCode
            try { (if (code < 400) c.inputStream else c.errorStream)?.close() } catch (e: Exception) {}
            c.disconnect()
            code
        } catch (e: Exception) {
            -1
        }
    }

    fun stop() {
        running = false
        thread = null
    }
}
