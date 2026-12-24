package com.crazyfruits.tv.diagnostics

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.view.View
import com.crazyfruits.tv.pose.Joint
import com.crazyfruits.tv.pose.MotionFrame

/** 摄像头画面叠加手臂骨骼，仅用于检测页。画面像照镜子一样左右翻转。 */
class SkeletonView(context: Context) : View(context) {
    private var picture: Bitmap? = null
    private var people: List<MotionFrame> = emptyList()
    private val box = RectF()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

    /** 在识别线程调用；复制一份，避免与下一帧争用。 */
    fun show(people: List<MotionFrame>, bitmap: Bitmap) {
        val copy = bitmap.copy(Bitmap.Config.ARGB_8888, false)
        post {
            picture = copy
            this.people = people
            invalidate()
        }
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(Color.BLACK)
        val bitmap = picture ?: return
        val scale = minOf(width.toFloat() / bitmap.width, height.toFloat() / bitmap.height)
        val w = bitmap.width * scale
        val h = bitmap.height * scale
        box.set((width - w) / 2, (height - h) / 2, (width + w) / 2, (height + h) / 2)
        canvas.save()
        canvas.scale(-1f, 1f, width / 2f, height / 2f)
        canvas.drawBitmap(bitmap, null, box, paint)
        people.map { it.body }.forEach {
            line(canvas, Color.WHITE, it.leftShoulder, it.rightShoulder)
            line(canvas, LEFT, it.leftShoulder, it.leftElbow, it.leftWrist)
            line(canvas, RIGHT, it.rightShoulder, it.rightElbow, it.rightWrist)
        }
        canvas.restore()
    }

    private fun line(canvas: Canvas, color: Int, vararg joints: Joint) {
        paint.color = color
        paint.strokeWidth = 8f
        val points = joints.map { box.left + it.x * box.width() to box.top + it.y * box.height() }
        points.zipWithNext { (x1, y1), (x2, y2) -> canvas.drawLine(x1, y1, x2, y2, paint) }
        // 置信度不足的点画小一些。
        joints.forEachIndexed { i, j ->
            canvas.drawCircle(points[i].first, points[i].second, if (j.confidence >= 0.5f) 14f else 6f, paint)
        }
    }

    private companion object {
        const val LEFT = 0xFF4FE3FF.toInt()
        const val RIGHT = 0xFFFFB02E.toInt()
    }
}
