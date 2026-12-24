package com.crazyfruits.tv

import android.graphics.BitmapFactory
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.crazyfruits.tv.pose.PoseEngine
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PoseEngineTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    /** 照片由 CI 从 MediaPipe 官方测试素材下载，不入库；本地没有时跳过。 */
    @Test
    fun findsBothWristsOfPersonFacingCamera() {
        val assets = instrumentation.context.assets
        assumeTrue("person.jpg" in assets.list("").orEmpty())
        val photo = assets.open("person.jpg").use { BitmapFactory.decodeStream(it) }
        PoseEngine.create(instrumentation.targetContext, gpu = false).use { engine ->
            val frame = (1L..5L).map { engine.detect(photo, it * 50) }.last()
            val body = frame.body
            assertNotNull(body)
            // 面向镜头且画面未镜像：人的左侧在画面右边。
            assertTrue(body!!.leftShoulder.x > body.rightShoulder.x)
            assertTrue(body.leftWrist.confidence > 0.5f && body.rightWrist.confidence > 0.5f)
            assertTrue(frame.toJson().startsWith("{\"timestamp\":250,"))
        }
    }

    @Test
    fun emptyPictureHasNoPlayer() {
        val blank = android.graphics.Bitmap.createBitmap(640, 480, android.graphics.Bitmap.Config.ARGB_8888)
        PoseEngine.create(instrumentation.targetContext, gpu = false).use { assertNull(it.detect(blank, 1).body) }
    }
}
