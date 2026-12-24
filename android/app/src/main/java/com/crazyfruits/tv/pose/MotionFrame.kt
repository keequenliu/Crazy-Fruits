package com.crazyfruits.tv.pose

import java.util.Locale

/** 一个关键点，坐标按画面宽高归一化，左上角为原点，未镜像。 */
data class Joint(val x: Float, val y: Float, val confidence: Float)

/** 识别结果。字段与 shared/types/motion.ts 的 MotionFrame 一一对应。 */
data class MotionFrame(
    val timestamp: Long,
    /** 画面宽 / 高。 */
    val aspect: Float,
    /** 没有检测到人时为 null。 */
    val body: Body?,
) {
    data class Body(
        val leftShoulder: Joint,
        val rightShoulder: Joint,
        val leftElbow: Joint,
        val rightElbow: Joint,
        val leftWrist: Joint,
        val rightWrist: Joint,
    )

    fun toJson(): String {
        val left = body?.leftWrist ?: MISSING
        val right = body?.rightWrist ?: MISSING
        val joints = body?.let {
            """{"left_shoulder":${json(it.leftShoulder)},"right_shoulder":${json(it.rightShoulder)},""" +
                """"left_elbow":${json(it.leftElbow)},"right_elbow":${json(it.rightElbow)}}"""
        } ?: "null"
        return """{"timestamp":$timestamp,"aspect":${num(aspect)},""" +
            """"left_wrist_x":${num(left.x)},"left_wrist_y":${num(left.y)},"left_confidence":${num(left.confidence)},""" +
            """"right_wrist_x":${num(right.x)},"right_wrist_y":${num(right.y)},"right_confidence":${num(right.confidence)},""" +
            """"body":$joints}"""
    }

    private fun json(j: Joint) = """{"x":${num(j.x)},"y":${num(j.y)},"confidence":${num(j.confidence)}}"""

    private fun num(v: Float) = String.format(Locale.ROOT, "%.5f", v)

    private companion object {
        val MISSING = Joint(0f, 0f, 0f)
    }
}
