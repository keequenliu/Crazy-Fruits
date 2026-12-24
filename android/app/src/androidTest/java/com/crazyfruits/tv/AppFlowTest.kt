package com.crazyfruits.tv

import android.Manifest
import android.graphics.Bitmap
import android.os.SystemClock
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
import com.crazyfruits.tv.pose.MotionFrame
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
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
        repeat(2) {
            val frames = CountDownLatch(15)
            val states = mutableListOf<CameraState>()
            val pipeline = MotionPipeline(
                ApplicationProvider.getApplicationContext(),
                PipelineConfig(cameraId = null, rotation = 0, gpu = false),
                object : MotionPipeline.Listener {
                    override fun onStatus(state: CameraState, detail: String) {
                        states += state
                    }

                    override fun onFrame(frame: MotionFrame, bitmap: Bitmap) = frames.countDown()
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
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            waitFor(scenario, "window.__game && __game.scene.isActive('Menu')")
            SystemClock.sleep(1500)
            screenshot("menu")
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_DPAD_CENTER)
            waitFor(scenario, "__game.scene.isActive('Calibration') && __services.input.status.state === 'streaming'")
            waitFor(scenario, "__services.input.poseFps(performance.now()) > 0")
            screenshot("calibration")
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
            waitFor(scenario, "__game.scene.isActive('Menu') && __services.input.status.state === 'idle'")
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
        var last = ""
        while (SystemClock.uptimeMillis() < deadline) {
            val latch = CountDownLatch(1)
            scenario.onActivity { activity ->
                val js = "(function(){try{return !!($condition)}catch(e){return String(e)}})()"
                activity.webView.evaluateJavascript(js) {
                    last = it
                    latch.countDown()
                }
            }
            latch.await(5, TimeUnit.SECONDS)
            if (last == "true") return
            SystemClock.sleep(300)
        }
        screenshot("failure")
        throw AssertionError("等待超时：$condition，最后结果 $last")
    }

    private fun screenshot(name: String) {
        val dir = instrumentation.targetContext.getExternalFilesDir("screenshots")!!
        instrumentation.uiAutomation.takeScreenshot()?.let { bitmap ->
            File(dir, "$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
}
