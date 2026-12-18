package app.viucore.display

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.util.Range
import kotlin.math.abs

/**
 * Bewegung vor dem Tablet über die Frontkamera erkennen – nur grobe Helligkeitsmuster (40×30 Felder),
 * Bilder werden weder gespeichert noch verschickt. Meldet Bewegung höchstens alle 1,5 s.
 */
class Motion(private val a: MainActivity) {
    private val cm = a.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    private var thread: HandlerThread? = null
    private var handler: Handler? = null
    private var camera: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var reader: ImageReader? = null
    private var prev: IntArray? = null
    private var lastHit = 0L
    @Volatile private var sens = 2

    val cameraId: String? = try {
        cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT }
            ?: cm.cameraIdList.firstOrNull()
    } catch (e: Exception) {
        null
    }
    val hasCamera get() = cameraId != null
    val running get() = camera != null

    @SuppressLint("MissingPermission")
    fun start(sensitivity: Int) {
        sens = sensitivity.coerceIn(1, 3)
        if (running || cameraId == null || !a.hasCameraPermission()) return
        val t = HandlerThread("viucore-motion").also { it.start() }
        thread = t
        val h = Handler(t.looper)
        handler = h
        val id = cameraId ?: return
        // kleinste Bildgröße – reicht für Bewegung und spart Strom
        val sizes = cm.getCameraCharacteristics(id).get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)?.getOutputSizes(ImageFormat.YUV_420_888)
        val size = sizes?.filter { it.width >= 160 }?.minByOrNull { it.width * it.height } ?: sizes?.firstOrNull() ?: return
        val r = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 2)
        reader = r
        r.setOnImageAvailableListener({ rd ->
            val img = try { rd.acquireLatestImage() } catch (e: Exception) { null } ?: return@setOnImageAvailableListener
            try {
                val plane = img.planes[0]
                val buf = plane.buffer
                val rowStride = plane.rowStride
                val w = img.width
                val hh = img.height
                val gx = 40
                val gy = 30
                val cur = IntArray(gx * gy)
                for (y in 0 until gy) for (x in 0 until gx) {
                    val px = x * w / gx
                    val py = y * hh / gy
                    val i = py * rowStride + px
                    if (i < buf.limit()) cur[y * gx + x] = buf.get(i).toInt() and 0xff
                }
                val p = prev
                prev = cur
                if (p != null) {
                    var changed = 0
                    for (i in cur.indices) if (abs(cur[i] - p[i]) > 28) changed++
                    val need = when (sens) { 1 -> 0.10; 3 -> 0.025; else -> 0.05 } * cur.size
                    val now = System.currentTimeMillis()
                    if (changed >= need && now - lastHit > 1500) {
                        lastHit = now
                        a.main.post { a.onMotion() }
                    }
                }
            } finally {
                img.close()
            }
        }, h)
        try {
            cm.openCamera(id, object : CameraDevice.StateCallback() {
                override fun onOpened(c: CameraDevice) {
                    camera = c
                    try {
                        @Suppress("DEPRECATION")
                        c.createCaptureSession(listOf(r.surface), object : CameraCaptureSession.StateCallback() {
                            override fun onConfigured(s: CameraCaptureSession) {
                                session = s
                                val req = c.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW)
                                req.addTarget(r.surface)
                                // wenige Bilder pro Sekunde genügen
                                req.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, Range(5, 15))
                                try { s.setRepeatingRequest(req.build(), null, h) } catch (e: Exception) { stop() }
                            }

                            override fun onConfigureFailed(s: CameraCaptureSession) = stop()
                        }, h)
                    } catch (e: Exception) {
                        stop()
                    }
                }

                override fun onDisconnected(c: CameraDevice) = stop()
                override fun onError(c: CameraDevice, error: Int) = stop()
            }, h)
        } catch (e: Exception) {
            stop()
        }
    }

    fun stop() {
        try { session?.close() } catch (e: Exception) {}
        try { camera?.close() } catch (e: Exception) {}
        try { reader?.close() } catch (e: Exception) {}
        session = null
        camera = null
        reader = null
        prev = null
        thread?.quitSafely()
        thread = null
        handler = null
    }
}
