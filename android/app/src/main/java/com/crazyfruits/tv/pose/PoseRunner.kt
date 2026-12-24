package com.crazyfruits.tv.pose

import android.content.Context
import android.graphics.Bitmap
import android.os.SystemClock
import android.util.Log

enum class Acceleration(val key: String, val label: String) {
    AUTO("auto", "自动"),
    CPU("cpu", "CPU"),
    GPU("gpu", "GPU");

    companion object {
        fun of(key: String?) = entries.find { it.key == key } ?: AUTO
    }
}

/** 跨次启动记住的信息。 */
interface AccelerationMemory {
    /** 之前的比较结果；没有比较过时为 null。 */
    var verdict: Verdict?

    /**
     * GPU 正在试运行。试运行结束会清除；如果启动时发现仍为 true，说明上次应用在 GPU 驱动里崩溃了。
     * 必须立即落盘。
     */
    var gpuOnTrial: Boolean
}

/**
 * 按加速方式运行识别。自动模式先用 CPU，看到人之后让 CPU 和 GPU 识别同一批画面，然后留下更快的一个。
 * GPU 无法创建、运行出错或曾让应用崩溃时，都改用 CPU。创建和调用须在同一线程。
 */
class PoseRunner(
    private val context: Context,
    private val mode: Acceleration,
    private val players: Int,
    private val memory: AccelerationMemory,
) : AutoCloseable {
    private var active: PoseEngine
    /** 只在比较期间存在。 */
    private var challenger: PoseEngine? = null
    private var benchmark: DelegateBenchmark? = null
    private var trialFrames = 0

    /** 当前方式及原因，显示在检测页。 */
    var description = ""
        private set
    val delegateName: String get() = if (active.gpu) "GPU" else "CPU"

    init {
        val crashed = memory.gpuOnTrial
        if (crashed) {
            memory.gpuOnTrial = false
            memory.verdict = Verdict(gpu = false, summary = "上次使用 GPU 时应用意外退出")
        }
        val known = memory.verdict
        // 手动选了 GPU 也一样：崩溃后的这一次先用 CPU，否则可能每次启动都崩溃。
        val wantGpu = !crashed && (mode == Acceleration.GPU || (mode == Acceleration.AUTO && known?.gpu == true))
        val gpu = if (wantGpu) tryGpu() else null
        active = gpu ?: PoseEngine.create(context, gpu = false, players = players)
        when {
            wantGpu && gpu == null -> Unit // 原因已由 tryGpu 写入
            !crashed && mode != Acceleration.AUTO -> description = "手动选择"
            known != null -> description = known.summary
            else -> {
                benchmark = DelegateBenchmark()
                description = "看到人后开始比较 CPU 和 GPU"
            }
        }
    }

    /** 返回识别到的每个人。 */
    fun detect(bitmap: Bitmap, timestampMs: Long): List<MotionFrame> {
        if (active.gpu) return detectOnGpu(bitmap, timestampMs)
        val t0 = SystemClock.uptimeMillis()
        val result = active.detect(bitmap, timestampMs)
        val cpuTime = SystemClock.uptimeMillis() - t0
        if (benchmark != null && result.isNotEmpty()) compare(bitmap, timestampMs, result, cpuTime)
        return result
    }

    override fun close() {
        // 正常关闭不算崩溃。
        if (memory.gpuOnTrial) memory.gpuOnTrial = false
        challenger?.close()
        active.close()
    }

    private fun detectOnGpu(bitmap: Bitmap, timestampMs: Long): List<MotionFrame> = try {
        active.detect(bitmap, timestampMs).also {
            if (memory.gpuOnTrial && ++trialFrames >= TRIAL_FRAMES) memory.gpuOnTrial = false
        }
    } catch (e: RuntimeException) {
        giveUpGpu("GPU 运行出错：${e.message}")
        active.closeQuietly()
        active = PoseEngine.create(context, gpu = false, players = players)
        active.detect(bitmap, timestampMs)
    }

    private fun compare(bitmap: Bitmap, timestampMs: Long, cpu: List<MotionFrame>, cpuTime: Long) {
        val bench = benchmark ?: return
        val gpuEngine = challenger ?: tryGpu().also { challenger = it }
        if (gpuEngine == null) {
            benchmark = null
            return
        }
        description = "正在比较 CPU 和 GPU"
        try {
            val t0 = SystemClock.uptimeMillis()
            val gpu = gpuEngine.detect(bitmap, timestampMs)
            bench.add(cpu, cpuTime, gpu, SystemClock.uptimeMillis() - t0)
        } catch (e: RuntimeException) {
            gpuEngine.closeQuietly()
            challenger = null
            benchmark = null
            return giveUpGpu("GPU 运行出错：${e.message}")
        }
        if (!bench.done) return

        val verdict = bench.decide()
        Log.i(TAG, "$players 人：${verdict.summary}")
        memory.gpuOnTrial = false
        memory.verdict = verdict
        description = verdict.summary
        benchmark = null
        challenger = null
        if (verdict.gpu) {
            active.close()
            active = gpuEngine
        } else {
            gpuEngine.close()
        }
    }

    private fun tryGpu(): PoseEngine? = try {
        memory.gpuOnTrial = true
        PoseEngine.create(context, gpu = true, players = players)
    } catch (e: RuntimeException) {
        giveUpGpu("GPU 无法启动：${e.message}")
        null
    }

    private fun giveUpGpu(reason: String) {
        Log.w(TAG, reason)
        memory.gpuOnTrial = false
        memory.verdict = Verdict(gpu = false, summary = reason)
        description = reason
    }

    /** 已经出错的引擎，关闭时可能再次报错。 */
    private fun PoseEngine.closeQuietly() {
        try {
            close()
        } catch (e: RuntimeException) {
            Log.w(TAG, "关闭 GPU 识别时出错：${e.message}")
        }
    }

    private companion object {
        const val TAG = "PoseRunner"
        const val TRIAL_FRAMES = 30
    }
}
