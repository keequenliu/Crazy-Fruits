package com.crazyfruits.tv

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.os.SystemClock
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.crazyfruits.tv.pose.Acceleration
import com.crazyfruits.tv.pose.AccelerationMemory
import com.crazyfruits.tv.pose.PoseEngine
import com.crazyfruits.tv.pose.PoseRunner
import com.crazyfruits.tv.pose.Verdict
import com.crazyfruits.tv.pose.toJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PoseEngineTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext

    private class Memory(override var verdict: Verdict? = null, override var gpuOnTrial: Boolean = false) : AccelerationMemory

    /** 照片由 CI 从 MediaPipe 官方测试素材下载，不入库；本地没有时跳过。 */
    private fun photo(): Bitmap {
        val assets = instrumentation.context.assets
        assumeTrue("person.jpg" in assets.list("").orEmpty())
        return assets.open("person.jpg").use { BitmapFactory.decodeStream(it) }
    }

    /** 把同一张照片左右拼起来，当作两个人并排站。 */
    private fun twoPeople(): Bitmap {
        val one = photo()
        return Bitmap.createBitmap(one.width * 2, one.height, Bitmap.Config.ARGB_8888).also {
            Canvas(it).apply {
                drawBitmap(one, 0f, 0f, null)
                drawBitmap(one, one.width.toFloat(), 0f, null)
            }
        }
    }

    @Test
    fun findsBothWristsOfPersonFacingCamera() {
        val photo = photo()
        PoseEngine.create(context, gpu = false, players = 1).use { engine ->
            val people = (1L..5L).map { engine.detect(photo, it * 50) }.last()
            assertEquals(1, people.size)
            val body = people[0].body
            // 面向镜头且画面未镜像：人的左侧在画面右边。
            assertTrue(body.leftShoulder.x > body.rightShoulder.x)
            assertTrue(body.leftWrist.confidence > 0.5f && body.rightWrist.confidence > 0.5f)
            assertTrue(people.toJson().startsWith("[{\"timestamp\":250,"))
        }
    }

    @Test
    fun findsTwoPeopleSideBySide() {
        val picture = twoPeople()
        PoseEngine.create(context, gpu = false, players = 2).use { engine ->
            val people = (1L..5L).map { engine.detect(picture, it * 50) }.last()
            assertEquals(2, people.size)
            val (a, b) = people.map { it.body.leftShoulder.x }.sorted()
            assertTrue(a < 0.5f && b > 0.5f)
        }
    }

    /** 不判定快慢，只把单人和双人的耗时写进日志作参考。 */
    @Test
    fun logsCostOfSecondPlayer() {
        val picture = Bitmap.createScaledBitmap(twoPeople(), 640, 213, true)
        for (players in 1..2) {
            PoseEngine.create(context, gpu = false, players = players).use { engine ->
                val times = (1L..40L).map {
                    val t0 = SystemClock.elapsedRealtimeNanos()
                    engine.detect(picture, it * 50)
                    (SystemClock.elapsedRealtimeNanos() - t0) / 1e6
                }
                Log.i("PoseTiming", "上限 $players 人：中位数 %.1f ms".format(times.drop(10).sorted()[15]))
            }
        }
    }

    @Test
    fun emptyPictureHasNoPlayer() {
        val blank = Bitmap.createBitmap(640, 480, Bitmap.Config.ARGB_8888)
        PoseEngine.create(context, gpu = false, players = 2).use { assertTrue(it.detect(blank, 1).isEmpty()) }
    }

    /** 不论模拟器的 GPU 能不能用，自动模式都要得出结论，并且识别始终不中断。 */
    @Test
    fun autoModeAlwaysSettlesAndKeepsDetecting() {
        val photo = photo()
        val memory = Memory()
        PoseRunner(context, Acceleration.AUTO, players = 1, memory).use { runner ->
            for (i in 1L..40L) assertEquals("第 $i 帧", 1, runner.detect(photo, i * 50).size)
            Log.i("PoseTiming", "自动选择：${runner.delegateName}，${runner.description}")
        }
        assertNotNull(memory.verdict)
        assertFalse(memory.gpuOnTrial)
    }

    @Test
    fun avoidsGpuAfterItCrashedTheApp() {
        val memory = Memory(verdict = Verdict(gpu = true, summary = ""), gpuOnTrial = true)
        PoseRunner(context, Acceleration.AUTO, players = 1, memory).use { assertEquals("CPU", it.delegateName) }
        assertFalse(memory.verdict!!.gpu)
    }
}
