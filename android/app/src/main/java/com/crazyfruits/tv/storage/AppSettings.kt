package com.crazyfruits.tv.storage

import com.crazyfruits.tv.camera.PipelineConfig
import org.json.JSONException
import org.json.JSONObject

/** 游戏设置由网页定义并整体存为 JSON；外壳只读写其中与识别有关的两项。 */
class AppSettings(private val db: GameDatabase) {
    var gameJson: String
        get() = db.getSetting(GAME) ?: "{}"
        set(value) = db.putSetting(GAME, value)

    /** 检测页里手动选定的摄像头；空表示自动。 */
    var cameraId: String?
        get() = db.getSetting(CAMERA)?.ifEmpty { null }
        set(value) = db.putSetting(CAMERA, value.orEmpty())

    var rotation: Int
        get() = json().optInt("rotation", 0)
        set(value) = edit("rotation", value)

    var gpu: Boolean
        get() = json().optBoolean("gpu", false)
        set(value) = edit("gpu", value)

    fun pipelineConfig() = PipelineConfig(cameraId, rotation, gpu)

    private fun edit(key: String, value: Any) {
        gameJson = json().put(key, value).toString()
    }

    private fun json(): JSONObject = try {
        JSONObject(gameJson)
    } catch (e: JSONException) {
        JSONObject()
    }

    private companion object {
        const val GAME = "game"
        const val CAMERA = "camera_id"
    }
}
