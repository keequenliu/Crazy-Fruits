package com.crazyfruits.tv.pose

import kotlin.math.abs

/** 用同一批画面比较 CPU 和 GPU 识别，决定用哪个。不依赖安卓，便于单元测试。 */
class DelegateBenchmark {
    private val cpuMs = mutableListOf<Long>()
    private val gpuMs = mutableListOf<Long>()
    private var disagreements = 0

    val done: Boolean get() = cpuMs.size >= WARM_UP + SAMPLES

    fun add(cpu: List<MotionFrame>, cpuTime: Long, gpu: List<MotionFrame>, gpuTime: Long) {
        cpuMs += cpuTime
        gpuMs += gpuTime
        if (cpuMs.size > WARM_UP && !agree(cpu, gpu)) disagreements++
    }

    fun decide(): Verdict {
        val cpu = median(cpuMs)
        val gpu = median(gpuMs)
        val reason = when {
            // 有的 GPU 驱动能跑但算错，速度再快也不能用。
            disagreements > SAMPLES / 3 -> "GPU 结果不准"
            gpu > cpu * MIN_GAIN -> "CPU 更快或相当"
            else -> "GPU 更快"
        }
        return Verdict(gpu = reason == "GPU 更快", summary = "$reason（CPU $cpu ms，GPU $gpu ms）")
    }

    /** CPU 找到的每个人，GPU 都应在几乎相同的位置找到。 */
    private fun agree(cpu: List<MotionFrame>, gpu: List<MotionFrame>): Boolean = cpu.all { c ->
        gpu.any { g -> near(c.body.leftShoulder, g.body.leftShoulder) && near(c.body.rightShoulder, g.body.rightShoulder) }
    }

    private fun near(a: Joint, b: Joint) = abs(a.x - b.x) < TOLERANCE && abs(a.y - b.y) < TOLERANCE

    /** 取中位数，不受个别卡顿影响；前几帧包含初始化，不计入。 */
    private fun median(times: List<Long>) = times.drop(WARM_UP).sorted().let { it[it.size / 2] }

    companion object {
        const val WARM_UP = 3
        const val SAMPLES = 12
        /** GPU 还要画游戏画面，至少快一成才值得用。 */
        private const val MIN_GAIN = 0.9
        private const val TOLERANCE = 0.06f
    }
}

/** 比较结果。 */
data class Verdict(val gpu: Boolean, val summary: String)
