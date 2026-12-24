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
    val gpu: Boolean,
) : AutoCloseable {

    /** 返回识别到的每个人，顺序不固定；没有人时为空。 */
    fun detect(bitmap: Bitmap, timestampMs: Long): List<MotionFrame> {
        val result = landmarker.detectForVideo(BitmapImageBuilder(bitmap).build(), timestampMs)
        return result.landmarks().map {
            MotionFrame(
                timestamp = timestampMs,
                aspect = bitmap.width.toFloat() / bitmap.height,
                body = MotionFrame.Body(
                    leftShoulder = joint(it[11]),
                    rightShoulder = joint(it[12]),
                    leftElbow = joint(it[13]),
                    rightElbow = joint(it[14]),
                    leftWrist = joint(it[15]),
                    rightWrist = joint(it[16]),
                ),
            )
        }
    }

    override fun close() = landmarker.close()

    /** 画面外的点是模型猜的，不可信。 */
    private fun joint(p: NormalizedLandmark): Joint {
        val inside = p.x() in 0f..1f && p.y() in 0f..1f
        return Joint(p.x(), p.y(), if (inside) p.visibility().orElse(0f) else 0f)
    }

    companion object {
        private const val MODEL = "pose_landmarker_lite.task"

        /**
         * GPU 不可用时抛出 RuntimeException。
         * @param players 最多识别几个人。人数不足时模型每帧都会重新找人，所以单人时不要设成 2。
         */
        fun create(context: Context, gpu: Boolean, players: Int): PoseEngine {
            val delegate = if (gpu) Delegate.GPU else Delegate.CPU
            val options = PoseLandmarker.PoseLandmarkerOptions.builder()
                .setBaseOptions(BaseOptions.builder().setModelAssetPath(MODEL).setDelegate(delegate).build())
                .setRunningMode(RunningMode.VIDEO)
                .setNumPoses(players)
                .build()
            return PoseEngine(PoseLandmarker.createFromOptions(context, options), gpu)
        }
    }
}
