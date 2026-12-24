package com.crazyfruits.tv.lan

import org.json.JSONArray
import org.json.JSONObject

/** 成绩存取，由 GameDatabase 实现。 */
interface ScoreStore {
    /** 最近的成绩。本机打出的没有 device 字段。 */
    fun exportResults(limit: Int): JSONArray

    /** 存入其他电视的成绩，uid 已有的跳过，返回新增条数。 */
    fun mergeResults(results: List<JSONObject>): Int
}

/** 同步时电视之间传的成绩。只有比赛数据，没有画面和身份信息。 */
object Scores {
    const val MAX = 2000
    private val MODES = setOf("classic", "timed", "frenzy")
    private val DIFFICULTIES = setOf("easy", "normal", "hard")
    private val UID = Regex("[0-9a-f-]{16,40}")
    private val COUNTS = listOf("score", "sliced", "maxCombo", "bombs")

    /** 导出时给本机成绩补上本机的名字。 */
    fun export(store: ScoreStore, device: String): JSONArray {
        val results = store.exportResults(MAX)
        for (i in 0 until results.length()) {
            val r = results.getJSONObject(i)
            if (!r.has("device")) r.put("device", device)
        }
        return results
    }

    /** 收到的数据来自网络，只留下格式正确的条目。 */
    fun parse(results: JSONArray?): List<JSONObject> {
        if (results == null) return emptyList()
        return (0 until minOf(results.length(), MAX)).mapNotNull { results.optJSONObject(it) }.filter(::valid)
    }

    private fun valid(r: JSONObject) = r.optString("mode") in MODES &&
        r.optString("difficulty") in DIFFICULTIES &&
        UID.matches(r.optString("uid")) &&
        r.optString("device").length in 1..20 &&
        r.optInt("players") in 1..2 &&
        COUNTS.all { r.optInt(it, -1) in 0..1_000_000 } &&
        r.optLong("durationMs", -1) in 0..86_400_000 &&
        r.optLong("playedAt", -1) in 0..4_102_444_800_000
}
