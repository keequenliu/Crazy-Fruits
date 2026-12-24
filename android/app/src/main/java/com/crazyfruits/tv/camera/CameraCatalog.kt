package com.crazyfruits.tv.camera

import android.content.Context
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.util.Range
import android.util.Size
import kotlin.math.abs

/** 系统报告的一个摄像头。 */
data class CameraInfo(
    val id: String,
    /** CameraCharacteristics.LENS_FACING_*；系统没有报告时为 null。 */
    val facing: Int?,
    val sensorOrientation: Int,
    val sizes: List<Size>,
    val fpsRanges: List<Range<Int>>,
) {
    val facingName: String
        get() = when (facing) {
            CameraCharacteristics.LENS_FACING_FRONT -> "前置"
            CameraCharacteristics.LENS_FACING_BACK -> "后置"
            CameraCharacteristics.LENS_FACING_EXTERNAL -> "外接"
            else -> "未知朝向"
        }

    /** 接近 640×480、且与传感器最大画面同比例的尺寸，避免裁掉左右两侧。 */
    fun analysisSize(): Size? {
        val largest = sizes.maxByOrNull { it.width.toLong() * it.height } ?: return null
        val aspect = largest.width.toFloat() / largest.height
        val usable = sizes.filter { it.width >= 320 && it.height >= 240 }.ifEmpty { sizes }
        val sameAspect = usable.filter { abs(it.width.toFloat() / it.height - aspect) < 0.03f }.ifEmpty { usable }
        return sameAspect.minByOrNull { abs(it.width * it.height - 640 * 480) }
    }

    /** 不超过 30 FPS 中最快、最稳定的一档：下限越高，暗处快门越不会拖长，挥手越不容易糊。 */
    fun fpsRange(): Range<Int>? =
        fpsRanges.filter { it.upper <= 30 }.ifEmpty { fpsRanges }
            .maxWithOrNull(compareBy({ it.upper }, { it.lower }))
}

object CameraCatalog {
    /**
     * 列出全部摄像头，按优先级排序。
     * 不能只认“前置”：华为 MateTV 文档说明其屏幕顶部的摄像头报告为后置，磁吸摄像头也可能报告为外接。
     */
    fun list(context: Context): List<CameraInfo> {
        val manager = context.getSystemService(CameraManager::class.java)
        return manager.cameraIdList.map { id ->
            val c = manager.getCameraCharacteristics(id)
            CameraInfo(
                id = id,
                facing = c.get(CameraCharacteristics.LENS_FACING),
                sensorOrientation = c.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 0,
                sizes = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
                    ?.getOutputSizes(ImageFormat.YUV_420_888)?.toList().orEmpty(),
                fpsRanges = c.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)?.toList().orEmpty(),
            )
        }.sortedBy { PRIORITY.indexOf(it.facing).let { i -> if (i < 0) PRIORITY.size else i } }
    }

    private val PRIORITY = listOf<Int?>(
        CameraCharacteristics.LENS_FACING_FRONT,
        CameraCharacteristics.LENS_FACING_EXTERNAL,
        CameraCharacteristics.LENS_FACING_BACK,
    )
}
