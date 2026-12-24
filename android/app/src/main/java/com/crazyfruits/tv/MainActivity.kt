package com.crazyfruits.tv

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import com.crazyfruits.tv.camera.CameraState
import com.crazyfruits.tv.camera.MotionPipeline
import com.crazyfruits.tv.diagnostics.DiagnosticsActivity
import com.crazyfruits.tv.lan.LanService
import com.crazyfruits.tv.pose.MotionFrame
import com.crazyfruits.tv.pose.toJson
import com.crazyfruits.tv.storage.AppSettings
import com.crazyfruits.tv.storage.GameDatabase
import com.crazyfruits.tv.web.GameBridge
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicReference

/** 游戏外壳：全屏网页 + 摄像头管理 + 遥控器按键转发。 */
class MainActivity : Activity(), GameBridge.Host, LanService.Host {
    lateinit var webView: WebView
        private set
    private lateinit var appSettings: AppSettings
    private lateinit var lan: LanService
    @Volatile
    private var pipeline: MotionPipeline? = null

    /** 游戏是否需要摄像头；切到后台时先释放，回来再打开。 */
    private var cameraWanted = false
    @Volatile
    private var cameraState = CameraState.IDLE
    private var players = 1
    private var visible = false
    /** 玩家主动退出。 */
    private var exiting = false
    /** 首页已经画到屏幕上。在那之前不启动识别。 */
    private var pageDrawn = false
    private var reloadOnReturn = false
    private val latestPose = AtomicReference<List<MotionFrame>?>()
    /** 上一帧动作数据网页还没处理完。只在界面线程读写。 */
    private var poseInFlight = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val db = GameDatabase(this)
        appSettings = AppSettings(db)
        lan = LanService(appSettings, db, this)

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        webView = WebView(this).apply {
            setBackgroundColor(getColor(R.color.background))
            settings.javaScriptEnabled = true
            // 应用有局域网权限，但游戏页面本身只能读包内文件。
            settings.blockNetworkLoads = true
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    assets.shouldInterceptRequest(request.url)

                /** 只允许包内页面。 */
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                    request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN

                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    // 内存不足等原因导致网页进程退出时重建界面，而不是整个应用崩溃。
                    stopCamera()
                    recreate()
                    return true
                }
            }
            addJavascriptInterface(GameBridge(db, appSettings, lan, this@MainActivity), "CrazyFruitsNative")
        }
        setContentView(webView)
        webView.loadUrl(GAME_URL)
    }

    override fun onStart() {
        super.onStart()
        visible = true
        lan.setVisible(true)
        if (reloadOnReturn) {
            // 检测页可能改了设置，重新加载让游戏读到新值。
            reloadOnReturn = false
            cameraWanted = false
            pageDrawn = false
            poseInFlight = false
            webView.reload()
        }
        call("onLifecycle", "\"resume\"")
        updateCamera()
    }

    override fun onStop() {
        visible = false
        lan.setVisible(false)
        call("onLifecycle", "\"pause\"")
        updateCamera()
        super.onStop()
    }

    override fun onDestroy() {
        cameraWanted = false
        updateCamera()
        // 先从窗口移除再销毁，否则图形资源不会正常释放。
        setContentView(View(this))
        webView.destroy()
        super.onDestroy()
        // 退出时连进程一起结束：摄像头和内存立即释放，下次打开从干净的状态开始。
        // 旧版系统网页组件在同一进程里第二次创建画布时，模拟器上每次都是空白。
        if (exiting) Process.killProcess(Process.myPid())
    }

    // —— 摄像头 ——

    override fun startCamera(players: Int) = runOnUiThread {
        this.players = players
        cameraWanted = true
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            afterPageDrawn { updateCamera() }
        } else {
            sendStatus(CameraState.REQUESTING_PERMISSION, "")
            requestPermissions(arrayOf(Manifest.permission.CAMERA), REQUEST_CAMERA)
        }
    }

    override fun stopCamera() = runOnUiThread {
        cameraWanted = false
        updateCamera()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        // 结果为空表示弹窗被系统打断；此时由管线自己检查权限并报告。
        if (requestCode == REQUEST_CAMERA) afterPageDrawn { updateCamera() }
    }

    /**
     * 识别组件加载时会占满处理器，还会创建自己的图形环境；和网页的首次绘制撞在一起时，
     * 模拟器上出现过游戏在运行、屏幕却一片空白。先让首页显示出来，再启动识别。
     */
    private fun afterPageDrawn(action: () -> Unit) {
        if (pageDrawn) return action()
        webView.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
            override fun onComplete(requestId: Long) {
                webView.postDelayed({
                    if (isDestroyed) return@postDelayed
                    pageDrawn = true
                    action()
                }, FIRST_DRAW_MS)
            }
        })
    }

    private fun updateCamera() {
        val shouldRun = cameraWanted && visible && pageDrawn
        if (shouldRun && pipeline == null) {
            val memory = appSettings.accelerationMemory(players, "${BuildConfig.VERSION_CODE}/${Build.DISPLAY}")
            pipeline = MotionPipeline(this, appSettings.pipelineConfig(players), memory, PipelineListener()).also { it.start() }
        } else if (!shouldRun) {
            pipeline?.stop()
            pipeline = null
            cameraState = CameraState.IDLE
        }
    }

    private inner class PipelineListener : MotionPipeline.Listener {
        override fun onStatus(state: CameraState, detail: String) = runOnUiThread { sendStatus(state, detail) }

        override fun onFrame(people: List<MotionFrame>, bitmap: Bitmap) {
            if (latestPose.getAndSet(people) == null) runOnUiThread { sendPose() }
        }
    }

    /** 等网页处理完上一帧再送最新的一帧：网页卡顿时丢帧，而不是排队造成越来越大的延迟。 */
    private fun sendPose() {
        if (poseInFlight || isDestroyed) return
        val people = latestPose.getAndSet(null) ?: return
        poseInFlight = true
        webView.evaluateJavascript("window.CrazyFruitsWeb&&CrazyFruitsWeb.onPose(${people.toJson()})") {
            poseInFlight = false
            sendPose()
        }
    }

    // —— 与网页通信 ——

    private fun sendStatus(state: CameraState, detail: String) {
        cameraState = state
        call("onCameraStatus", JSONObject().put("state", state.key).put("detail", detail).toString())
    }

    private fun call(method: String, json: String) {
        webView.evaluateJavascript("window.CrazyFruitsWeb&&CrazyFruitsWeb.$method($json)", null)
    }

    // —— 局域网页面，在网络线程被调用 ——

    override fun page(): ByteArray = assets.open("lan/index.html").use { it.readBytes() }

    override fun status(): JSONObject {
        val json = JSONObject().put("version", BuildConfig.VERSION_NAME).put("camera", cameraState.key)
        pipeline?.stats?.let {
            json.put("resolution", "${it.width}×${it.height}")
                .put("delegate", it.delegate)
                .put("delegateReason", it.delegateReason)
                .put("convertMs", it.convertMs)
                .put("inferMs", it.inferMs)
                .put("frames", it.frames)
                .put("interruptions", it.interruptions)
                .put("lastError", it.lastError)
        }
        return json
    }

    override fun settings(): JSONObject = JSONObject(appSettings.gameJson)

    /** 由游戏校验并保存，设置页和正在进行的游戏同时生效。 */
    override fun applySettings(json: JSONObject) = runOnUiThread { call("onSettings", json.toString()) }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val key = when (event.keyCode) {
            KeyEvent.KEYCODE_DPAD_UP -> "up"
            KeyEvent.KEYCODE_DPAD_DOWN -> "down"
            KeyEvent.KEYCODE_DPAD_LEFT -> "left"
            KeyEvent.KEYCODE_DPAD_RIGHT -> "right"
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> "ok"
            KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_ESCAPE -> "back"
            else -> return super.dispatchKeyEvent(event)
        }
        val repeatable = key != "ok" && key != "back"
        if (event.action == KeyEvent.ACTION_DOWN && (event.repeatCount == 0 || repeatable)) {
            // 页面没起来时返回键仍要能退出。
            val fallback = if (key == "back") "||(window.__started||CrazyFruitsNative.exitApp())" else ""
            webView.evaluateJavascript("(window.CrazyFruitsWeb&&CrazyFruitsWeb.onKey(\"$key\"))$fallback", null)
        }
        return true
    }

    override fun openDiagnostics() = runOnUiThread {
        reloadOnReturn = true
        startActivity(Intent(this, DiagnosticsActivity::class.java))
    }

    override fun exitApp() = runOnUiThread {
        exiting = true
        finish()
    }

    private companion object {
        const val REQUEST_CAMERA = 1
        const val FIRST_DRAW_MS = 800L
        const val GAME_URL = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}/assets/www/index.html"
    }
}
