package com.crazyfruits.tv.storage

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.crazyfruits.tv.lan.ScoreStore
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** 本机 SQLite：设置和成绩。成绩字段与 shared/types/game.ts 的 GameResult 对应。 */
class GameDatabase(context: Context, name: String? = "crazy_fruits.db") :
    SQLiteOpenHelper(context.applicationContext, name, null, 3), ScoreStore {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        db.execSQL(
            """CREATE TABLE results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mode TEXT NOT NULL,
                difficulty TEXT NOT NULL,
                score INTEGER NOT NULL,
                sliced INTEGER NOT NULL,
                max_combo INTEGER NOT NULL,
                bombs INTEGER NOT NULL,
                duration_ms INTEGER NOT NULL,
                played_at INTEGER NOT NULL,
                players INTEGER NOT NULL DEFAULT 1,
                uid TEXT NOT NULL,
                device TEXT
            )""",
        )
        db.execSQL("CREATE UNIQUE INDEX results_uid ON results (uid)")
        db.execSQL("CREATE INDEX results_score ON results (score DESC, played_at DESC)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // 第 2 版区分单人和双人，之前的成绩都是单人。
        if (oldVersion < 2) db.execSQL("ALTER TABLE results ADD COLUMN players INTEGER NOT NULL DEFAULT 1")
        // 第 3 版支持多台电视同步：uid 用来去重，device 是成绩来自哪台电视，本机的为空。
        if (oldVersion < 3) {
            db.execSQL("ALTER TABLE results ADD COLUMN uid TEXT NOT NULL DEFAULT ''")
            db.execSQL("ALTER TABLE results ADD COLUMN device TEXT")
            db.execSQL("UPDATE results SET uid = lower(hex(randomblob(16)))")
            db.execSQL("CREATE UNIQUE INDEX results_uid ON results (uid)")
        }
    }

    fun getSetting(key: String): String? =
        readableDatabase.rawQuery("SELECT value FROM settings WHERE key = ?", arrayOf(key)).use {
            if (it.moveToFirst()) it.getString(0) else null
        }

    fun putSetting(key: String, value: String) {
        val row = ContentValues().apply {
            put("key", key)
            put("value", value)
        }
        writableDatabase.insertWithOnConflict("settings", null, row, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun removeSetting(key: String) {
        writableDatabase.delete("settings", "key = ?", arrayOf(key))
    }

    fun saveResult(json: JSONObject) {
        writableDatabase.insertOrThrow("results", null, row(json, UUID.randomUUID().toString(), device = null))
    }

    /** 排行榜，包含从其他电视同步来的成绩。 */
    fun topResults(limit: Int, mode: String, players: Int): JSONArray = query(
        "WHERE mode = ? AND players = ? ORDER BY score DESC, played_at DESC LIMIT ?",
        mode, players.toString(), limit.toString(),
    )

    /** 本机的成绩统计。 */
    fun stats(mode: String, players: Int): JSONObject = readableDatabase.rawQuery(
        "SELECT COUNT(*), IFNULL(MAX(score), 0), IFNULL(SUM(sliced), 0), IFNULL(MAX(max_combo), 0) " +
            "FROM results WHERE mode = ? AND players = ? AND device IS NULL",
        arrayOf(mode, players.toString()),
    ).use {
        it.moveToFirst()
        JSONObject()
            .put("games", it.getInt(0))
            .put("bestScore", it.getInt(1))
            .put("totalSliced", it.getInt(2))
            .put("bestCombo", it.getInt(3))
    }

    override fun exportResults(limit: Int): JSONArray = query("ORDER BY played_at DESC LIMIT ?", limit.toString())

    override fun mergeResults(results: List<JSONObject>): Int {
        val db = writableDatabase
        var added = 0
        db.beginTransaction()
        try {
            for (r in results) {
                val row = row(r, r.getString("uid"), r.getString("device"))
                if (db.insertWithOnConflict("results", null, row, SQLiteDatabase.CONFLICT_IGNORE) != -1L) added++
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return added
    }

    private fun row(json: JSONObject, uid: String, device: String?) = ContentValues().apply {
        put("mode", json.getString("mode"))
        put("difficulty", json.getString("difficulty"))
        put("score", json.getInt("score"))
        put("sliced", json.getInt("sliced"))
        put("max_combo", json.getInt("maxCombo"))
        put("bombs", json.getInt("bombs"))
        put("duration_ms", json.getLong("durationMs"))
        put("played_at", json.getLong("playedAt"))
        put("players", json.getInt("players"))
        put("uid", uid)
        put("device", device)
    }

    private fun query(tail: String, vararg args: String): JSONArray {
        val out = JSONArray()
        readableDatabase.rawQuery(
            "SELECT mode, difficulty, score, sliced, max_combo, bombs, duration_ms, played_at, players, uid, device " +
                "FROM results $tail",
            args,
        ).use {
            while (it.moveToNext()) {
                out.put(
                    JSONObject()
                        .put("mode", it.getString(0))
                        .put("difficulty", it.getString(1))
                        .put("score", it.getInt(2))
                        .put("sliced", it.getInt(3))
                        .put("maxCombo", it.getInt(4))
                        .put("bombs", it.getInt(5))
                        .put("durationMs", it.getLong(6))
                        .put("playedAt", it.getLong(7))
                        .put("players", it.getInt(8))
                        .put("uid", it.getString(9))
                        // 本机成绩的 device 为 null，put 会略去这一项。
                        .put("device", it.getString(10)),
                )
            }
        }
        return out
    }
}
