package com.crazyfruits.tv.camera

import android.graphics.Bitmap
import android.media.Image

/**
 * YUV_420_888 → ARGB 位图，同时缩小和旋转。
 * 位图重复使用，下一次 convert 会覆盖上一次的内容。
 */
class YuvConverter {
    private var pixels = IntArray(0)
    private var bitmap: Bitmap? = null
    private var yBytes = ByteArray(0)
    private var uBytes = ByteArray(0)
    private var vBytes = ByteArray(0)

    /** @param rotation 顺时针旋转角度：0、90、180、270 */
    fun convert(image: Image, rotation: Int): Bitmap {
        val step = maxOf(1, image.width / MAX_WIDTH)
        val w = image.width / step
        val h = image.height / step
        val (yPlane, uPlane, vPlane) = image.planes
        yBytes = read(yPlane, yBytes)
        uBytes = read(uPlane, uBytes)
        vBytes = read(vPlane, vBytes)
        val yRow = yPlane.rowStride
        val yPix = yPlane.pixelStride
        val uvRow = uPlane.rowStride
        val uvPix = uPlane.pixelStride

        val quarter = rotation == 90 || rotation == 270
        val outW = if (quarter) h else w
        val outH = if (quarter) w else h
        if (pixels.size != w * h) pixels = IntArray(w * h)

        // 目标下标 = origin + 列 * dx + 行 * dy，旋转只体现在这三个数上。
        val origin: Int
        val dx: Int
        val dy: Int
        when (rotation) {
            90 -> { origin = outW - 1; dx = outW; dy = -1 }
            180 -> { origin = w * h - 1; dx = -1; dy = -outW }
            270 -> { origin = (outH - 1) * outW; dx = -outW; dy = 1 }
            else -> { origin = 0; dx = 1; dy = outW }
        }
        for (row in 0 until h) {
            val srcY = row * step
            val yBase = srcY * yRow
            val uvBase = (srcY shr 1) * uvRow
            var out = origin + row * dy
            for (col in 0 until w) {
                val srcX = col * step
                val uv = uvBase + (srcX shr 1) * uvPix
                val y = (yBytes[yBase + srcX * yPix].toInt() and 0xff) shl 10
                val u = (uBytes[uv].toInt() and 0xff) - 128
                val v = (vBytes[uv].toInt() and 0xff) - 128
                // BT.601 全范围，10 位定点。
                val r = clamp((y + 1436 * v) shr 10)
                val g = clamp((y - 352 * u - 731 * v) shr 10)
                val b = clamp((y + 1815 * u) shr 10)
                pixels[out] = (0xff shl 24) or (r shl 16) or (g shl 8) or b
                out += dx
            }
        }
        val target = bitmap?.takeIf { it.width == outW && it.height == outH }
            ?: Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888).also { bitmap = it }
        target.setPixels(pixels, 0, outW, 0, 0, outW, outH)
        return target
    }

    /** 先整块拷到数组，逐字节读直接缓冲区很慢。 */
    private fun read(plane: Image.Plane, reuse: ByteArray): ByteArray {
        val buffer = plane.buffer
        buffer.rewind()
        val size = buffer.remaining()
        val out = if (reuse.size == size) reuse else ByteArray(size)
        buffer.get(out)
        return out
    }

    private fun clamp(v: Int) = if (v < 0) 0 else if (v > 255) 255 else v

    private companion object {
        const val MAX_WIDTH = 640
    }
}
