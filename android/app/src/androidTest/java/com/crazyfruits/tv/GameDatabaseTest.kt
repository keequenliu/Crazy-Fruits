package com.crazyfruits.tv

import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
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

    private fun result(score: Int, combo: Int = 2) = JSONObject(
        """{"mode":"classic","difficulty":"normal","score":$score,"sliced":3,"maxCombo":$combo,
           "bombs":1,"durationMs":45000,"playedAt":${1_700_000_000_000 + score}}""",
    )

    @Test
    fun resultsAreRankedAndSummed() {
        listOf(30, 120, 75).forEach { db.saveResult(result(it, combo = it / 10)) }
        val top = db.topResults(2)
        assertEquals(2, top.length())
        assertEquals(120, top.getJSONObject(0).getInt("score"))
        assertEquals(1_700_000_000_075, top.getJSONObject(1).getLong("playedAt"))
        val stats = db.stats()
        assertEquals(3, stats.getInt("games"))
        assertEquals(120, stats.getInt("bestScore"))
        assertEquals(9, stats.getInt("totalSliced"))
        assertEquals(12, stats.getInt("bestCombo"))
    }

    @Test
    fun nativeEditsKeepOtherGameSettings() {
        val settings = AppSettings(db)
        assertEquals(0, settings.rotation)
        settings.gameJson = """{"sound":false,"rotation":90}"""
        settings.gpu = true
        val json = JSONObject(settings.gameJson)
        assertEquals(false, json.getBoolean("sound"))
        assertEquals(90, settings.rotation)
        assertEquals(true, json.getBoolean("gpu"))
        settings.cameraId = "1"
        settings.cameraId = null
        assertNull(settings.cameraId)
    }
}
