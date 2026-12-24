package com.crazyfruits.tv

import com.crazyfruits.tv.pose.DelegateBenchmark
import com.crazyfruits.tv.pose.Joint
import com.crazyfruits.tv.pose.MotionFrame
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DelegateBenchmarkTest {
    private fun person(x: Float): MotionFrame {
        val j = Joint(x, 0.5f, 0.9f)
        return MotionFrame(1, 1.5f, MotionFrame.Body(j, j, j, j, j, j))
    }

    private fun run(cpuMs: Long, gpuMs: Long, gpuSees: List<MotionFrame> = listOf(person(0.5f))) =
        DelegateBenchmark().apply {
            // 第一帧包含初始化，很慢，不应影响结论。
            add(listOf(person(0.5f)), 900, gpuSees, 5000)
            while (!done) add(listOf(person(0.5f)), cpuMs, gpuSees, gpuMs)
        }.decide()

    @Test
    fun picksGpuOnlyWhenClearlyFaster() {
        assertTrue(run(cpuMs = 90, gpuMs = 40).gpu)
        assertFalse(run(cpuMs = 90, gpuMs = 88).gpu)
        assertFalse(run(cpuMs = 40, gpuMs = 90).gpu)
        assertEquals("GPU 更快（CPU 90 ms，GPU 40 ms）", run(cpuMs = 90, gpuMs = 40).summary)
    }

    @Test
    fun rejectsFastButWrongGpu() {
        assertFalse(run(90, 10, gpuSees = emptyList()).gpu)
        assertFalse(run(90, 10, gpuSees = listOf(person(0.8f))).gpu)
    }

    @Test
    fun orderOfPeopleDoesNotMatter() {
        val bench = DelegateBenchmark()
        while (!bench.done) bench.add(listOf(person(0.2f), person(0.8f)), 90, listOf(person(0.8f), person(0.2f)), 40)
        assertTrue(bench.decide().gpu)
    }
}
