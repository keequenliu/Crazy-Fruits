package com.crazyfruits.tv.pose

import android.content.Context
import android.graphics.Bitmap
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.components.containers.NormalizedLandmark
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker

/** 本机人体姿态识别（MediaPipe Pose Landmarker Lite）。创建和调用须在同一线程。 */
class PoseEngine private constructor(
    private val landmarker: PoseLandmarker,
    val delegateName: String,
    /** 请求 GPU 但不可用、已改用 CPU 时的原因。 */
    val fallbackReason: String?,
) : AutoCloseable {

    fun detect(bitmap: Bitmap, timestampMs: Long): MotionFrame {
        val result = landmarker.detectForVideo(BitmapImageBuilder(bitmap).build(), timestampMs)
        val marks = result.landmarks().firstOrNull()
        return MotionFrame(
            timestamp = timestampMs,
            aspect = bitmap.width.toFloat() / bitmap.height,
            body = marks?.let {
                MotionFrame.Body(
                    leftShoulder = joint(it[11]),
                    rightShoulder = joint(it[12]),
                    leftElbow = joint(it[13]),
                    rightElbow = joint(it[14]),
                    leftWrist = joint(it[15]),
                    rightWrist = joint(it[16]),
                )
            },
        )
    }

    override fun close() = landmarker.close()

    /** 画面外的点是模型猜的，不可信。 */
    private fun joint(p: NormalizedLandmark): Joint {
        val inside = p.x() in 0f..1f && p.y() in 0f..1f
        return Joint(p.x(), p.y(), if (inside) p.visibility().orElse(0f) else 0f)
    }

    companion object {
        private const val MODEL = "pose_landmarker_lite.task"

        fun create(context: Context, gpu: Boolean): PoseEngine {
            if (!gpu) return PoseEngine(open(context, Delegate.CPU), "CPU", null)
            return try {
                PoseEngine(open(context, Delegate.GPU), "GPU", null)
            } catch (e: RuntimeException) {
                PoseEngine(open(context, Delegate.CPU), "CPU", "GPU 不可用：${e.message}")
            }
        }

        private fun open(context: Context, delegate: Delegate): PoseLandmarker {
            val options = PoseLandmarker.PoseLandmarkerOptions.builder()
                .setBaseOptions(BaseOptions.builder().setModelAssetPath(MODEL).setDelegate(delegate).build())
                .setRunningMode(RunningMode.VIDEO)
                .setNumPoses(1)
                .build()
            return PoseLandmarker.createFromOptions(context, options)
        }
    }
}
