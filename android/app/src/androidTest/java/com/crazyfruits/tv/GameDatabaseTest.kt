package com.crazyfruits.tv

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.crazyfruits.tv.pose.Acceleration
import com.crazyfruits.tv.pose.Verdict
import com.crazyfruits.tv.storage.AppSettings
import com.crazyfruits.tv.storage.GameDatabase
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class GameDatabaseTest {
    private val db = GameDatabase(ApplicationProvider.getApplicationContext(), name = null)

    private fun result(score: Int, combo: Int = 2, players: Int = 1) = JSONObject(
        """{"mode":"classic","difficulty":"normal","score":$score,"sliced":3,"maxCombo":$combo,
           "bombs":1,"durationMs":45000,"playedAt":${1_700_000_000_000 + score},"players":$players}""",
    )

    @Test
    fun resultsAreRankedAndSummed() {
        listOf(30, 120, 75).forEach { db.saveResult(result(it, combo = it / 10)) }
        db.saveResult(result(999, players = 2))
        val top = db.topResults(2, "classic", players = 1)
        assertEquals(2, top.length())
        assertEquals(120, top.getJSONObject(0).getInt("score"))
        assertEquals(1_700_000_000_075, top.getJSONObject(1).getLong("playedAt"))
        val stats = db.stats("classic", players = 1)
        assertEquals(3, stats.getInt("games"))
        assertEquals(120, stats.getInt("bestScore"))
        assertEquals(9, stats.getInt("totalSliced"))
        assertEquals(12, stats.getInt("bestCombo"))
        assertEquals(999, db.topResults(5, "classic", players = 2).getJSONObject(0).getInt("score"))
    }

    @Test
    fun syncedResultsRankButDoNotCountAsOwn() {
        db.saveResult(result(50))
        val other = result(80).put("uid", "0123456789abcdef").put("device", "电视-0001")
        assertEquals(1, db.mergeResults(listOf(other)))
        assertEquals(0, db.mergeResults(listOf(other)))
        val top = db.topResults(5, "classic", players = 1)
        assertEquals("电视-0001", top.getJSONObject(0).getString("device"))
        assertEquals(false, top.getJSONObject(1).has("device"))
        assertEquals(50, db.stats("classic", players = 1).getInt("bestScore"))
        assertEquals(0, db.stats("timed", players = 1).getInt("games"))
        assertEquals(2, db.exportResults(10).length())
    }

    @Test
    fun nativeEditsKeepOtherGameSettings() {
        val settings = AppSettings(db)
        assertEquals(0, settings.rotation)
        settings.gameJson = """{"sound":false,"rotation":90}"""
        settings.acceleration = Acceleration.GPU
        val json = JSONObject(settings.gameJson)
        assertEquals(false, json.getBoolean("sound"))
        assertEquals(90, settings.rotation)
        assertEquals("gpu", json.getString("acceleration"))
        settings.cameraId = "1"
        settings.cameraId = null
        assertNull(settings.cameraId)
    }

    @Test
    fun accelerationVerdictExpiresWithVersion() {
        val settings = AppSettings(db)
        settings.accelerationMemory(1, "v1").verdict = Verdict(gpu = true, summary = "GPU 更快")
        assertEquals(true, settings.accelerationMemory(1, "v1").verdict?.gpu)
        assertNull(settings.accelerationMemory(1, "v2").verdict)
        assertNull(settings.accelerationMemory(2, "v1").verdict)
    }

    @Test
    fun oldResultsBecomeSinglePlayerAfterUpgrade() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val name = "upgrade_test.db"
        context.deleteDatabase(name)
        context.openOrCreateDatabase(name, Context.MODE_PRIVATE, null).use {
            it.execSQL("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
            it.execSQL(
                """CREATE TABLE results (id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL, difficulty TEXT NOT NULL,
                   score INTEGER NOT NULL, sliced INTEGER NOT NULL, max_combo INTEGER NOT NULL, bombs INTEGER NOT NULL,
                   duration_ms INTEGER NOT NULL, played_at INTEGER NOT NULL)""",
            )
            it.execSQL("INSERT INTO results VALUES (1, 'classic', 'normal', 55, 5, 2, 0, 1000, 1)")
            it.version = 1
        }
        GameDatabase(context, name).use { assertEquals(55, it.stats("classic", players = 1).getInt("bestScore")) }
        context.deleteDatabase(name)
    }
}
