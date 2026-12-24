package com.crazyfruits.tv.diagnostics

import android.Manifest
import android.app.Activity
import android.app.ActivityManager
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.webkit.WebView
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.crazyfruits.tv.camera.CameraCatalog
import com.crazyfruits.tv.camera.CameraInfo
import com.crazyfruits.tv.camera.CameraState
import com.crazyfruits.tv.camera.MotionPipeline
import com.crazyfruits.tv.pose.Acceleration
import com.crazyfruits.tv.pose.AccelerationMemory
import com.crazyfruits.tv.pose.MotionFrame
import com.crazyfruits.tv.pose.Verdict
import com.crazyfruits.tv.storage.AppSettings
import com.crazyfruits.tv.storage.GameDatabase
import java.util.concurrent.atomic.AtomicInteger

/**
 * 摄像头检测（设计文档 5.2）。电视上不一定能连调试工具，所以全部结果直接显示在屏幕上，拍照即可反馈。
 * 只显示系统版本和能力，不显示序列号等设备标识。
 */
class DiagnosticsActivity : Activity() {
    private lateinit var settings: AppSettings
    private lateinit var report: TextView
    private lateinit var preview: SkeletonView
    private lateinit var cameraButton: Button
    private lateinit var rotationButton: Button
    private lateinit var accelerationButton: Button
    private lateinit var playersButton: Button

    private val main = Handler(Looper.getMainLooper())
    private var pipeline: MotionPipeline? = null
    private var cameras: List<CameraInfo> = emptyList()
    private var cameraListError: String? = null
    private var state = CameraState.IDLE
    private var detail = ""
    private var startedAt = 0L
    private var lastFrames = 0L
    private var lastRefreshAt = 0L
    private var fps = 0f
    private var minFps = Float.MAX_VALUE
    private var players = 1
    /** 本轮同时看到的最多人数。 */
    private val mostPeople = AtomicInteger()

    private val refresh = object : Runnable {
        override fun run() {
            measure()
            report.text = describe()
            main.postDelayed(this, 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        settings = AppSettings(GameDatabase(this))
        buildLayout()
    }

    override fun onStart() {
        super.onStart()
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) restart()
        else {
            state = CameraState.REQUESTING_PERMISSION
            requestPermissions(arrayOf(Manifest.permission.CAMERA), 1)
        }
        main.post(refresh)
    }

    override fun onStop() {
        main.removeCallbacks(refresh)
        pipeline?.stop()
        pipeline = null
        super.onStop()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) = restart()

    private fun restart() {
        pipeline?.stop()
        try {
            cameras = CameraCatalog.list(this)
            cameraListError = null
        } catch (e: Exception) {
            cameraListError = "${e.javaClass.simpleName}：${e.message}"
        }
        startedAt = SystemClock.elapsedRealtime()
        lastRefreshAt = startedAt
        lastFrames = 0
        fps = 0f
        minFps = Float.MAX_VALUE
        mostPeople.set(0)
        updateButtons()
        pipeline = MotionPipeline(this, settings.pipelineConfig(players), memory(), object : MotionPipeline.Listener {
            override fun onStatus(state: CameraState, detail: String) = runOnUiThread {
                this@DiagnosticsActivity.state = state
                this@DiagnosticsActivity.detail = detail
            }

            override fun onFrame(people: List<MotionFrame>, bitmap: Bitmap) {
                mostPeople.accumulateAndGet(people.size, ::maxOf)
                preview.show(people, bitmap)
            }
        }).also { it.start() }
    }

    /**
     * 每次都重新比较，结果只用于显示：这里没有游戏画面占用 GPU，比出来的结论不能直接给游戏用。
     * GPU 崩溃标记与游戏共用，这样在这里崩溃后，游戏也会避开 GPU。
     */
    private fun memory(): AccelerationMemory {
        val shared = settings.accelerationMemory(players, version = "")
        return object : AccelerationMemory by shared {
            override var verdict: Verdict? = null
        }
    }

    private fun measure() {
        val now = SystemClock.elapsedRealtime()
        val frames = pipeline?.stats?.frames ?: 0
        if (now > lastRefreshAt) fps = (frames - lastFrames) * 1000f / (now - lastRefreshAt)
        // 开头几秒在加载模型，不计入最低帧率。
        if (lastFrames > 0 && now - startedAt > 5000) minFps = minOf(minFps, fps)
        lastRefreshAt = now
        lastFrames = frames
    }

    private fun describe(): String = buildString {
        val s = pipeline?.stats
        val granted = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val memory = ActivityManager.MemoryInfo().also { getSystemService(ActivityManager::class.java).getMemoryInfo(it) }
        val webView = WebView.getCurrentWebViewPackage()
        appendLine("【结论】${conclusion(granted)}")
        appendLine()
        // 结果放在前面，设备信息在后；内容较长时照片里也不会漏掉关键项。
        appendLine("状态：${state.key} $detail")
        if (s != null) {
            appendLine("最后错误：${s.lastError ?: "无"}")
            appendLine("实际帧率：%.1f（最低 %s）".format(fps, if (minFps == Float.MAX_VALUE) "-" else "%.1f".format(minFps)))
            appendLine("每帧耗时：转换 ${s.convertMs} ms，识别 ${s.inferMs} ms")
            appendLine("使用：#${s.camera?.id ?: "-"} ${s.width}×${s.height}，识别 ${s.delegate}")
            appendLine("加速：${s.delegateReason}")
            appendLine("识别人数：最多同时 ${mostPeople.get()} 人（上限 $players）")
            appendLine("运行：${(SystemClock.elapsedRealtime() - startedAt) / 1000} 秒，中断 ${s.interruptions} 次")
        }
        appendLine()
        appendLine("型号：${Build.MANUFACTURER} ${Build.MODEL}")
        appendLine("系统：${Build.DISPLAY}")
        appendLine("安卓 API：${Build.VERSION.SDK_INT}")
        appendLine("CPU 架构：${Build.SUPPORTED_ABIS.joinToString()}")
        appendLine("CPU 核数 / 内存：${Runtime.getRuntime().availableProcessors()} / ${memory.totalMem / (1 shl 20)} MB")
        appendLine("WebView：${webView?.let { "${it.packageName} ${it.versionName}" } ?: "未找到"}")
        appendLine("相机权限：${if (granted) "已允许" else "未允许"}")
        appendLine("摄像头数量：${cameraListError ?: cameras.size}")
        cameras.forEach { c ->
            val largest = c.sizes.maxByOrNull { it.width.toLong() * it.height }
            appendLine("  #${c.id} ${c.facingName} 方向${c.sensorOrientation}° 最大$largest 帧率${c.fpsRanges.joinToString("")}")
        }
    }

    private fun conclusion(granted: Boolean): String = when {
        !granted -> "没有相机权限，请在电视的应用权限管理中允许"
        state == CameraState.NO_CAMERA -> "系统没有向本应用提供摄像头"
        state == CameraState.ERROR -> "摄像头无法使用"
        state != CameraState.STREAMING -> "正在连接摄像头…"
        mostPeople.get() == 0 -> "已取到画面，请站到摄像头前"
        fps < 8 -> "能识别到人，但速度偏慢，请试试切换加速方式或改为 1 人"
        mostPeople.get() < players -> "可以单人玩；测双人请两人一起站到摄像头前"
        players == 2 -> "可以双人玩体感"
        else -> "可以玩体感"
    }

    // —— 界面 ——

    private fun buildLayout() {
        report = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.WHITE)
            setLineSpacing(0f, 1.05f)
        }
        preview = SkeletonView(this)
        cameraButton = button { nextCamera() }
        rotationButton = button {
            settings.rotation = (settings.rotation + 90) % 360
            restart()
        }
        accelerationButton = button {
            val all = Acceleration.entries
            settings.acceleration = all[(settings.acceleration.ordinal + 1) % all.size]
            restart()
        }
        playersButton = button {
            players = 3 - players
            restart()
        }
        val close = button { finish() }.apply { text = "关闭" }

        val content = LinearLayout(this).apply {
            addView(preview, LinearLayout.LayoutParams(0, MATCH_PARENT, 1f))
            addView(
                ScrollView(context).apply {
                    // 不抢遥控器焦点。
                    isFocusable = false
                    addView(report)
                },
                LinearLayout.LayoutParams(0, MATCH_PARENT, 1f).apply { marginStart = dp(20) },
            )
        }
        val buttons = LinearLayout(this).apply {
            gravity = Gravity.CENTER
            listOf(cameraButton, rotationButton, accelerationButton, playersButton, close).forEach {
                addView(it, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            }
        }
        setContentView(
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(28), dp(20), dp(28), dp(16))
                addView(content, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
                addView(buttons, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(10) })
            },
        )
        updateButtons()
        cameraButton.requestFocus()
    }

    private fun button(onClick: () -> Unit) = Button(this).apply {
        isAllCaps = false
        setOnClickListener { _: View -> onClick() }
    }

    private fun updateButtons() {
        cameraButton.text = "摄像头：${settings.cameraId?.let { "#$it" } ?: "自动"}"
        rotationButton.text = "旋转：${settings.rotation}°"
        accelerationButton.text = "加速：${settings.acceleration.label}"
        playersButton.text = "人数：$players"
    }

    /** 自动 → 各个摄像头 → 自动。 */
    private fun nextCamera() {
        val ids = listOf<String?>(null) + cameras.map { it.id }
        settings.cameraId = ids[(ids.indexOf(settings.cameraId) + 1) % ids.size]
        restart()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
}
