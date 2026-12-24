package com.crazyfruits.tv.storage

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

/** 本机 SQLite：设置和成绩。成绩字段与 shared/types/game.ts 的 GameResult 对应。 */
class GameDatabase(context: Context, name: String? = "crazy_fruits.db") :
    SQLiteOpenHelper(context.applicationContext, name, null, 1) {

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
                played_at INTEGER NOT NULL
            )""",
        )
        db.execSQL("CREATE INDEX results_score ON results (score DESC, played_at DESC)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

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

    fun saveResult(json: JSONObject) {
        val row = ContentValues().apply {
            put("mode", json.getString("mode"))
            put("difficulty", json.getString("difficulty"))
            put("score", json.getInt("score"))
            put("sliced", json.getInt("sliced"))
            put("max_combo", json.getInt("maxCombo"))
            put("bombs", json.getInt("bombs"))
            put("duration_ms", json.getLong("durationMs"))
            put("played_at", json.getLong("playedAt"))
        }
        writableDatabase.insertOrThrow("results", null, row)
    }

    fun topResults(limit: Int): JSONArray {
        val out = JSONArray()
        readableDatabase.rawQuery(
            """SELECT mode, difficulty, score, sliced, max_combo, bombs, duration_ms, played_at
               FROM results ORDER BY score DESC, played_at DESC LIMIT ?""",
            arrayOf(limit.toString()),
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
                        .put("playedAt", it.getLong(7)),
                )
            }
        }
        return out
    }

    fun stats(): JSONObject = readableDatabase.rawQuery(
        "SELECT COUNT(*), IFNULL(MAX(score), 0), IFNULL(SUM(sliced), 0), IFNULL(MAX(max_combo), 0) FROM results",
        null,
    ).use {
        it.moveToFirst()
        JSONObject()
            .put("games", it.getInt(0))
            .put("bestScore", it.getInt(1))
            .put("totalSliced", it.getInt(2))
            .put("bestCombo", it.getInt(3))
    }
}
