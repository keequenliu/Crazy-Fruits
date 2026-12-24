package com.crazyfruits.tv

import android.Manifest
import android.graphics.Bitmap
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import com.crazyfruits.tv.camera.CameraState
import com.crazyfruits.tv.camera.MotionPipeline
import com.crazyfruits.tv.camera.PipelineConfig
import com.crazyfruits.tv.diagnostics.DiagnosticsActivity
import com.crazyfruits.tv.lan.LanService
import com.crazyfruits.tv.pose.Acceleration
import com.crazyfruits.tv.pose.MotionFrame
import com.crazyfruits.tv.storage.AppSettings
import com.crazyfruits.tv.storage.GameDatabase
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** 在带模拟摄像头的安卓模拟器上走通外壳：网页加载、按键、摄像头、识别、释放。 */
@RunWith(AndroidJUnit4::class)
class AppFlowTest {
    @get:Rule
    val permission: GrantPermissionRule = GrantPermissionRule.grant(Manifest.permission.CAMERA)

    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    @Test
    fun pipelineStreamsFramesAndCanBeReopened() {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        val settings = AppSettings(GameDatabase(context, name = null))
        for (players in 1..2) {
            val frames = CountDownLatch(15)
            val states = mutableListOf<CameraState>()
            val pipeline = MotionPipeline(
                context,
                PipelineConfig(cameraId = null, rotation = 0, acceleration = Acceleration.AUTO, players = players),
                settings.accelerationMemory(players, "test"),
                object : MotionPipeline.Listener {
                    override fun onStatus(state: CameraState, detail: String) {
                        states += state
                    }

                    override fun onFrame(people: List<MotionFrame>, bitmap: Bitmap) = frames.countDown()
                },
            )
            pipeline.start()
            val ok = frames.await(60, TimeUnit.SECONDS)
            val stats = pipeline.stats
            pipeline.stop()
            assertTrue("状态 $states，$stats", ok)
            assertEquals(CameraState.STREAMING, states.last())
        }
    }

    @Test
    fun gameLoadsAndReachesCameraFromRemoteKeys() {
        // 模拟器按触屏手机启动，触摸模式下第一个方向键会被系统吃掉；电视没有触摸模式。
        instrumentation.setInTouchMode(false)
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            waitFor(scenario, "window.__game && __game.scene.isActive('Menu')")
            // 首页就打开摄像头，可以直接用手选。
            waitFor(scenario, "__services.input.status.state === 'streaming'")
            gameScreenshot(scenario, "menu")
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_DPAD_CENTER)
            waitFor(scenario, "__game.scene.isActive('Mode')")
            gameScreenshot(scenario, "mode")
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_DPAD_CENTER)
            waitFor(scenario, "__game.scene.isActive('Calibration') && __services.input.status.state === 'streaming'")
            waitFor(scenario, "__services.input.poseFps(performance.now()) > 0")
            gameScreenshot(scenario, "calibration")
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
            waitFor(scenario, "__game.scene.isActive('Menu')")
        }
    }

    @Test
    fun phonePageWorksWhileGameIsShown() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            waitFor(scenario, "window.__game && __game.scene.isActive('Menu')")
            evaluate(scenario, CATCH_ERRORS)
            evaluate(scenario, "CrazyFruitsNative.setLanEnabled(true)")
            waitFor(scenario, "JSON.parse(CrazyFruitsNative.lanState()).enabled")
            val code = evaluate(scenario, "JSON.parse(CrazyFruitsNative.lanState()).code").trim('"')
            assertTrue(String(URL("http://127.0.0.1:${LanService.PORT}/").readBytes()).contains("疯狂的水果"))
            val change = URL("http://127.0.0.1:${LanService.PORT}/api/settings").openConnection() as HttpURLConnection
            change.requestMethod = "PUT"
            change.setRequestProperty("X-Code", code)
            change.doOutput = true
            change.outputStream.use { it.write("""{"difficulty":"hard"}""".toByteArray()) }
            assertEquals(200, change.responseCode)
            waitFor(scenario, "__services.settings.difficulty === 'hard'")
            // 网页自己不能联网。
            evaluate(scenario, "fetch('http://127.0.0.1:${LanService.PORT}/').then(()=>window.__net='open',()=>window.__net='blocked')")
            waitFor(scenario, "window.__net === 'blocked'")
            evaluate(scenario, "(__game.scene.getScenes(true)[0].scene.start('Network'), 0)")
            waitFor(scenario, "__game.scene.isActive('Network')")
            gameScreenshot(scenario, "network")
            evaluate(scenario, "CrazyFruitsNative.setLanEnabled(false)")
        }
    }

    @Test
    fun diagnosticsShowsReport() {
        ActivityScenario.launch(DiagnosticsActivity::class.java).use {
            SystemClock.sleep(12_000)
            screenshot("diagnostics")
        }
    }

    private fun waitFor(scenario: ActivityScenario<MainActivity>, condition: String) {
        val deadline = SystemClock.uptimeMillis() + 60_000
        while (SystemClock.uptimeMillis() < deadline) {
            if (evaluate(scenario, "!!($condition)") == "true") return
            SystemClock.sleep(300)
        }
        screenshot("failure")
        val state = evaluate(
            scenario,
            "JSON.stringify([__game.scene.getScenes(true).map(s=>s.scene.key),__services.input.mode," +
                "__services.input.status,__game.loop.actualFps,__game.loop.running,__game.loop.frame,window.__errors,document.hasFocus(),navigator.userAgent])",
        )
        throw AssertionError("等待超时：$condition，当前状态 $state")
    }

    private fun evaluate(scenario: ActivityScenario<MainActivity>, expression: String): String {
        val latch = CountDownLatch(1)
        var result = "没有响应"
        scenario.onActivity { activity ->
            activity.webView.evaluateJavascript("(function(){try{return $expression}catch(e){return String(e)}})()") {
                result = it
                latch.countDown()
            }
        }
        latch.await(10, TimeUnit.SECONDS)
        return result
    }

    /** 摄像头和识别同时运行时，模拟器画得很慢；等游戏真的画了几帧再截图，并确认屏幕上有内容。 */
    private fun gameScreenshot(scenario: ActivityScenario<MainActivity>, name: String) {
        evaluate(scenario, CATCH_ERRORS)
        evaluate(scenario, "window.__from = __game.loop.frame")
        val start = SystemClock.uptimeMillis()
        waitFor(scenario, "__game.loop.frame - window.__from >= 8")
        Log.i("GameRender", "$name：8 帧用时 ${SystemClock.uptimeMillis() - start} ms，${evaluate(scenario, "__game.loop.actualFps")} FPS")
        SystemClock.sleep(1500)
        val shown = instrumentation.uiAutomation.takeScreenshot()!!.copy(Bitmap.Config.ARGB_8888, false)
        val colors = (1..200).map { shown.getPixel(shown.width * (it * 37 % 199 + 1) / 201, shown.height * it / 201) }.toSet()
        screenshot(name)
        assertTrue("$name 页面没有画出来", colors.size > 20)
    }

    private companion object {
        const val CATCH_ERRORS = "window.__errors ? 0 : (window.__errors=[], window.addEventListener('error',e=>__errors.push(e.message+' '+(e.error&&e.error.stack))), 0)"
    }

    private fun screenshot(name: String) {
        val dir = instrumentation.targetContext.getExternalFilesDir("screenshots")!!
        instrumentation.uiAutomation.takeScreenshot()?.let { bitmap ->
            val small = Bitmap.createScaledBitmap(bitmap.copy(Bitmap.Config.ARGB_8888, false), 960, 540, true)
            File(dir, "$name.jpg").outputStream().use { small.compress(Bitmap.CompressFormat.JPEG, 75, it) }
        }
    }
}
