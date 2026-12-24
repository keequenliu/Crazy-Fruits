package com.crazyfruits.tv.storage

import com.crazyfruits.tv.camera.PipelineConfig
import com.crazyfruits.tv.lan.LanMemory
import com.crazyfruits.tv.pose.Acceleration
import com.crazyfruits.tv.pose.AccelerationMemory
import com.crazyfruits.tv.pose.Verdict
import org.json.JSONException
import org.json.JSONObject

/** 游戏设置由网页定义并整体存为 JSON；外壳只读写其中与识别有关的两项。 */
class AppSettings(private val db: GameDatabase) : LanMemory {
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

    var acceleration: Acceleration
        get() = Acceleration.of(json().optString("acceleration"))
        set(value) = edit("acceleration", value.key)

    fun pipelineConfig(players: Int) = PipelineConfig(cameraId, rotation, acceleration, players)

    /** 单人和双人的负担不同，比较结果分开记。系统或应用更新后重新比较。 */
    fun accelerationMemory(players: Int, version: String): AccelerationMemory = object : AccelerationMemory {
        private val key = "acceleration_$players"

        override var verdict: Verdict?
            get() {
                val saved = JSONObject(db.getSetting(key) ?: return null)
                if (saved.getString("version") != version) return null
                return Verdict(saved.getBoolean("gpu"), saved.getString("summary"))
            }
            set(value) {
                val json = value?.let {
                    JSONObject().put("version", version).put("gpu", it.gpu).put("summary", it.summary).toString()
                }
                putOrRemove(key, json)
            }

        override var gpuOnTrial: Boolean
            get() = db.getSetting(TRIAL) == "1"
            set(value) = db.putSetting(TRIAL, if (value) "1" else "0")
    }

    override var lanEnabled: Boolean
        get() = db.getSetting("lan") == "1"
        set(value) = db.putSetting("lan", if (value) "1" else "0")

    override var lanCode: String?
        get() = db.getSetting("lan_code")
        set(value) = putOrRemove("lan_code", value)

    override var lanDevice: String?
        get() = db.getSetting("lan_device")
        set(value) = putOrRemove("lan_device", value)

    override var lanPeer: String?
        get() = db.getSetting("lan_peer")
        set(value) = putOrRemove("lan_peer", value)

    private fun putOrRemove(key: String, value: String?) =
        if (value == null) db.removeSetting(key) else db.putSetting(key, value)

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
        const val TRIAL = "gpu_on_trial"
    }
}
