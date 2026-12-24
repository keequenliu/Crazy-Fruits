package com.crazyfruits.tv.lan

import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.HttpURLConnection
import java.net.Socket
import java.net.URL

/** 在本机回环地址上真实开两个服务，互相同步。 */
class LanServiceTest {
    private class Memory : LanMemory {
        override var lanEnabled = true
        override var lanCode: String? = null
        override var lanDevice: String? = null
        override var lanPeer: String? = null
    }

    private class Tv(vararg scores: Int) : ScoreStore, LanService.Host {
        val rows = scores.mapTo(mutableListOf()) { result(it) }
        val memory = Memory()
        var applied: JSONObject? = null
        val lan = LanService(memory, this, this, port = 0, allowLoopback = true).also { it.setVisible(true) }
        val address get() = "127.0.0.1:${lan.boundPort}"

        override fun exportResults(limit: Int) = JSONArray(rows.map { JSONObject(it.toString()) })
        override fun mergeResults(results: List<JSONObject>): Int {
            val fresh = results.filter { r -> rows.none { it.getString("uid") == r.getString("uid") } }
            rows += fresh
            return fresh.size
        }
        override fun page() = "<html>".toByteArray()
        override fun status() = JSONObject().put("camera", "idle")
        override fun settings() = JSONObject().put("sound", true)
        override fun applySettings(json: JSONObject) {
            applied = json
        }
    }

    private val a = Tv(10, 20)
    private val b = Tv(30)

    @After
    fun stop() = listOf(a, b).forEach { it.lan.setVisible(false) }

    private fun call(tv: Tv, method: String, path: String, body: String? = null, code: String? = tv.lan.code): Pair<Int, String> {
        val c = URL("http://${tv.address}$path").openConnection() as HttpURLConnection
        c.requestMethod = method
        code?.let { c.setRequestProperty("X-Code", it) }
        if (body != null) {
            c.doOutput = true
            c.outputStream.use { it.write(body.toByteArray()) }
        }
        val status = c.responseCode
        return status to (if (status < 400) c.inputStream else c.errorStream).reader().readText()
    }

    private fun pairBody(tv: Tv, code: String = tv.lan.code) =
        JSONObject().put("address", tv.address).put("code", code).toString()

    @Test
    fun pairingSyncsBothWaysAndLaterGamesFollow() {
        val (status, body) = call(a, "POST", "/api/pair", pairBody(b))
        assertEquals(body, 200, status)
        assertEquals(3, a.rows.size)
        assertEquals(3, b.rows.size)
        assertEquals(a.lan.device, b.rows.first { it.getInt("score") == 10 }.getString("device"))
        a.rows += result(99)
        a.lan.sync()
        val deadline = System.currentTimeMillis() + 5000
        while (b.rows.size < 4 && System.currentTimeMillis() < deadline) Thread.sleep(20)
        assertEquals(4, b.rows.size)
    }

    @Test
    fun everythingButThePageNeedsTheCode() {
        assertEquals(200, call(a, "GET", "/", code = null).first)
        for (path in listOf("/api/results", "/api/status", "/api/settings")) {
            assertEquals(403, call(a, "GET", path, code = null).first)
            assertEquals(200, call(a, "GET", path).first)
        }
        repeat(10) { assertEquals(403, call(a, "GET", "/api/results", code = "x$it").first) }
        assertEquals("锁定后正确的也要等", 429, call(a, "GET", "/api/results").first)
    }

    @Test
    fun wrongPeerIsRejectedAndNotSaved() {
        assertEquals(400, call(a, "POST", "/api/pair", pairBody(b, "000000x")).first)
        val own = call(a, "POST", "/api/pair", pairBody(a))
        assertTrue(own.second, own.first == 400 && "本机" in own.second)
        for (outside in listOf("8.8.8.8", "example.com", "192.168.1.300", "")) {
            val body = JSONObject().put("address", outside).put("code", "123456").toString()
            assertEquals(400, call(a, "POST", "/api/pair", body).first)
        }
        assertNull(a.memory.lanPeer)
    }

    @Test
    fun malformedDataIsDropped() {
        val bad = listOf(
            result(1).put("mode", "<script>"),
            result(2).put("score", -5),
            result(3).put("uid", "x"),
            result(4).put("players", 7),
        )
        val body = JSONObject().put("device", "电视-X").put("results", JSONArray(bad.map { it.put("device", "电视-X") } + 5))
        assertEquals(200, call(a, "POST", "/api/sync", body.toString()).first)
        assertEquals(2, a.rows.size)
        assertEquals(400, call(a, "POST", "/api/sync", "不是 JSON").first)
        Socket("127.0.0.1", a.lan.boundPort!!).use {
            it.getOutputStream().write("GET /\r\n\r\n".toByteArray())
            assertTrue(it.getInputStream().reader().readText().startsWith("HTTP/1.1 400"))
        }
    }

    @Test
    fun settingsGoToTheGameAndTurningOffStopsTheServer() {
        assertEquals(200, call(a, "PUT", "/api/settings", """{"sound":false}""").first)
        assertEquals(false, a.applied!!.getBoolean("sound"))
        val code = a.lan.code
        a.lan.setEnabled(false)
        assertNull(a.lan.boundPort)
        a.lan.setEnabled(true)
        assertNotEquals(code, a.lan.code)
    }

    @Test
    fun onlyPrivateAddressesAreAccepted() {
        assertEquals(LanAddress("192.168.1.20", LanService.PORT), LanAddress.parse(" http://192.168.1.20/ "))
        assertEquals(LanAddress("10.0.0.3", 9000), LanAddress.parse("10.0.0.3:9000"))
        assertNull(LanAddress.parse("127.0.0.1"))
        assertNull(LanAddress.parse("1.2.3.4"))
    }

    private companion object {
        var next = 0
        fun result(score: Int) = JSONObject()
            .put("mode", "classic").put("difficulty", "normal").put("score", score).put("sliced", 1)
            .put("maxCombo", 1).put("bombs", 0).put("durationMs", 1000L).put("playedAt", 1_700_000_000_000L)
            .put("players", 1).put("uid", "%016x".format(next++))
    }
}
