package com.crazyfruits.tv.camera

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.hardware.display.DisplayManager
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.view.Display
import android.view.Surface
import com.crazyfruits.tv.pose.Acceleration
import com.crazyfruits.tv.pose.AccelerationMemory
import com.crazyfruits.tv.pose.MotionFrame
import com.crazyfruits.tv.pose.PoseRunner

/** 与 shared/interfaces/platform.ts 的 CameraState 对应。 */
enum class CameraState(val key: String) {
    IDLE("idle"),
    REQUESTING_PERMISSION("requesting_permission"),
    PERMISSION_DENIED("permission_denied"),
    NO_CAMERA("no_camera"),
    OPENING("opening"),
    STREAMING("streaming"),
    RECOVERING("recovering"),
    ERROR("error"),
}

data class PipelineConfig(
    /** 指定摄像头；null 表示按优先级自动选择。 */
    val cameraId: String?,
    /** 在系统报告的方向之外额外旋转的角度。 */
    val rotation: Int,
    val acceleration: Acceleration,
    /** 最多识别几个人。 */
    val players: Int,
)

/** 运行情况，供检测页显示。 */
data class PipelineStats(
    val camera: CameraInfo?,
    val width: Int,
    val height: Int,
    val delegate: String,
    /** 为什么用这种加速方式。 */
    val delegateReason: String,
    val convertMs: Long,
    val inferMs: Long,
    val frames: Long,
    val interruptions: Int,
    val lastError: String?,
)

/**
 * 摄像头采集 + 姿态识别。全部工作在一个后台线程上完成：识别没跑完时只保留最新一帧，
 * 因此识别慢只会降低帧率，不会积压延迟，也不占用界面线程。
 */
class MotionPipeline(
    context: Context,
    private val config: PipelineConfig,
    private val memory: AccelerationMemory,
    private val listener: Listener,
) {
    /** 回调都在后台线程。 */
    interface Listener {
        fun onStatus(state: CameraState, detail: String)
        /** bitmap 只在回调期间有效。 */
        fun onFrame(people: List<MotionFrame>, bitmap: Bitmap)
    }

    private val app = context.applicationContext
    private val manager = app.getSystemService(CameraManager::class.java)
    private val thread = HandlerThread("motion").apply { start() }
    private val handler = Handler(thread.looper)
    private val converter = YuvConverter()

    private var engine: PoseRunner? = null
    private var device: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var reader: ImageReader? = null
    private var info: CameraInfo? = null
    private var rotation = 0
    private var state = CameraState.IDLE
    private var stateSince = 0L
    private var stopped = false
    /** openCamera 已调用、结果还没回来。 */
    private var opening = false
    /** 每次打开或关闭加一，用来忽略上一次遗留的回调。 */
    private var generation = 0
    private var failures = 0
    private var lastFrameAt = 0L
    private var lastTimestamp = 0L

    @Volatile
    var stats = PipelineStats(null, 0, 0, "-", "", 0, 0, 0, 0, null)
        private set

    /** 摄像头装回或被别的应用释放后自动恢复。 */
    private val availability = object : CameraManager.AvailabilityCallback() {
        override fun onCameraAvailable(cameraId: String) {
            // 自己放弃时关闭摄像头也会触发这个回调，稍等再响应，否则会无休止地重试。
            val gaveUp = state == CameraState.ERROR && SystemClock.uptimeMillis() - stateSince > SETTLE_MS
            if (state == CameraState.NO_CAMERA || gaveUp) {
                failures = 0
                open()
            }
        }
    }

    private val watchdog = object : Runnable {
        override fun run() {
            if (stopped) return
            if (state == CameraState.STREAMING && SystemClock.uptimeMillis() - lastFrameAt > STALL_MS) {
                fail("超过 ${STALL_MS / 1000} 秒没有收到画面")
            }
            handler.postDelayed(this, 1000)
        }
    }

    fun start() {
        handler.post {
            open()
            manager.registerAvailabilityCallback(availability, handler)
            handler.postDelayed(watchdog, 1000)
        }
    }

    /** 释放摄像头和识别引擎。之后此对象不可再用。 */
    fun stop() {
        handler.post {
            stopped = true
            manager.unregisterAvailabilityCallback(availability)
            closeCamera()
            engine?.close()
            engine = null
            // 摄像头还在打开途中时，线程要留到结果回来，才能把它关掉。
            if (opening) handler.postDelayed({ thread.quitSafely() }, STALL_MS) else thread.quitSafely()
        }
    }

    @SuppressLint("MissingPermission") // 已在下面检查
    private fun open() {
        if (stopped) return
        closeCamera()
        if (app.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            return report(CameraState.PERMISSION_DENIED, "")
        }
        try {
            val cameras = CameraCatalog.list(app).filter { it.sizes.isNotEmpty() }
            // 指定的摄像头不在时退回自动选择；连续失败时依次换下一个。
            val camera = cameras.find { it.id == config.cameraId }
                ?: cameras.getOrNull(failures % maxOf(1, cameras.size))
                ?: return report(CameraState.NO_CAMERA, "系统没有向应用提供任何摄像头")
            report(if (failures > 0) CameraState.RECOVERING else CameraState.OPENING, "")
            if (engine == null) {
                engine = PoseRunner(app, config.acceleration, config.players, memory)
            }
            val size = camera.analysisSize()!!
            info = camera
            rotation = uprightRotation(camera)
            stats = stats.copy(camera = camera, width = size.width, height = size.height)

            val current = generation
            reader = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 2).apply {
                setOnImageAvailableListener({ onImage(it, current) }, handler)
            }
            opening = true
            manager.openCamera(camera.id, DeviceCallback(current), handler)
        } catch (e: Exception) {
            opening = false
            fail(describe(e))
        } catch (e: LinkageError) {
            // 识别库与电视 CPU 不匹配，重试没有意义。
            stats = stats.copy(lastError = "识别组件无法加载：${e.message}")
            report(CameraState.ERROR, "识别组件无法加载：${e.message}")
        }
    }

    private inner class DeviceCallback(private val current: Int) : CameraDevice.StateCallback() {
        override fun onOpened(camera: CameraDevice) {
            opening = false
            if (current != generation) return camera.close()
            device = camera
            try {
                createSession(camera, current)
            } catch (e: Exception) {
                fail(describe(e))
            }
        }

        override fun onDisconnected(camera: CameraDevice) {
            opening = false
            camera.close()
            if (current == generation) fail("摄像头已断开或被其他应用占用")
        }

        override fun onError(camera: CameraDevice, error: Int) {
            opening = false
            camera.close()
            if (current == generation) fail(deviceError(error))
        }
    }

    @Suppress("DEPRECATION") // 新接口需要 API 28，这里兼容更早版本
    private fun createSession(camera: CameraDevice, current: Int) {
        val surface = reader!!.surface
        camera.createCaptureSession(
            listOf(surface),
            object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(s: CameraCaptureSession) {
                    if (current != generation) return
                    session = s
                    try {
                        val request = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                            addTarget(surface)
                            info?.fpsRange()?.let { set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, it) }
                        }
                        s.setRepeatingRequest(request.build(), null, handler)
                        lastFrameAt = SystemClock.uptimeMillis()
                        // 收到第一帧才算成功：有的设备能打开却不出画面，此时由看门狗处理。
                        handler.postDelayed({
                            if (current == generation && state != CameraState.STREAMING) fail("摄像头已打开，但没有输出画面")
                        }, STALL_MS)
                    } catch (e: Exception) {
                        fail(describe(e))
                    }
                }

                override fun onConfigureFailed(s: CameraCaptureSession) {
                    if (current == generation) fail("摄像头不支持所选的画面格式")
                }
            },
            handler,
        )
    }

    private fun onImage(source: ImageReader, current: Int) {
        // 只取最新一帧，处理期间积压的旧帧直接丢弃。
        val image = source.acquireLatestImage() ?: return
        val t0 = SystemClock.uptimeMillis()
        val bitmap = image.use { if (current == generation) converter.convert(it, rotation) else null } ?: return
        val t1 = SystemClock.uptimeMillis()
        val runner = engine ?: return
        val people = try {
            val timestamp = maxOf(t0, lastTimestamp + 1)
            lastTimestamp = timestamp
            runner.detect(bitmap, timestamp)
        } catch (e: RuntimeException) {
            engine?.close()
            engine = null
            return fail("识别出错：${e.message}")
        }
        val t2 = SystemClock.uptimeMillis()
        lastFrameAt = t2
        failures = 0
        stats = stats.copy(
            delegate = runner.delegateName,
            delegateReason = runner.description,
            convertMs = t1 - t0,
            inferMs = t2 - t1,
            frames = stats.frames + 1,
        )
        if (state != CameraState.STREAMING) report(CameraState.STREAMING, "")
        listener.onFrame(people, bitmap)
    }

    /** 出错后自动重试几次，仍不行就报告给玩家。 */
    private fun fail(reason: String) {
        Log.w(TAG, reason)
        closeCamera()
        failures++
        stats = stats.copy(interruptions = stats.interruptions + 1, lastError = reason)
        if (failures > MAX_RETRIES) return report(CameraState.ERROR, reason)
        report(CameraState.RECOVERING, reason)
        val current = generation
        handler.postDelayed({ if (current == generation) open() }, RETRY_MS * failures)
    }

    private fun closeCamera() {
        generation++
        session = null
        device?.close()
        device = null
        reader?.close()
        reader = null
    }

    private fun report(next: CameraState, detail: String) {
        state = next
        stateSince = SystemClock.uptimeMillis()
        listener.onStatus(next, detail)
    }

    /** 把画面转正所需的顺时针角度。 */
    private fun uprightRotation(camera: CameraInfo): Int {
        val display = app.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)
        val screen = when (display?.rotation) {
            Surface.ROTATION_90 -> 90
            Surface.ROTATION_180 -> 180
            Surface.ROTATION_270 -> 270
            else -> 0
        }
        val facing = if (camera.facing == CameraCharacteristics.LENS_FACING_FRONT) screen else -screen
        return Math.floorMod(camera.sensorOrientation + facing + config.rotation, 360)
    }

    private fun describe(e: Exception) = "${e.javaClass.simpleName}：${e.message}"

    private fun deviceError(code: Int) = when (code) {
        CameraDevice.StateCallback.ERROR_CAMERA_IN_USE -> "摄像头正被其他应用使用"
        CameraDevice.StateCallback.ERROR_MAX_CAMERAS_IN_USE -> "同时打开的摄像头过多"
        CameraDevice.StateCallback.ERROR_CAMERA_DISABLED -> "系统策略禁止应用使用摄像头"
        CameraDevice.StateCallback.ERROR_CAMERA_DEVICE -> "摄像头设备出错"
        CameraDevice.StateCallback.ERROR_CAMERA_SERVICE -> "系统摄像头服务出错"
        else -> "摄像头错误 $code"
    }

    private companion object {
        const val TAG = "MotionPipeline"
        const val SETTLE_MS = 3000L
        const val STALL_MS = 4000L
        const val RETRY_MS = 800L
        const val MAX_RETRIES = 5
    }
}
