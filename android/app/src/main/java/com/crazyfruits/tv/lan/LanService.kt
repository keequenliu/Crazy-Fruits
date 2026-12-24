package com.crazyfruits.tv.lan

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** 局域网设置的存取，由 AppSettings 实现。 */
interface LanMemory {
    var lanEnabled: Boolean
    var lanCode: String?
    var lanDevice: String?
    /** 已配对的电视："地址 访问码"。 */
    var lanPeer: String?
}

/**
 * 局域网功能：手机或电脑用浏览器看成绩、看状态、改设置；两台电视互相同步成绩。
 * 默认关闭，只在游戏显示时运行；所有数据接口都要访问码。关闭或出错都不影响游戏。
 */
class LanService(
    private val memory: LanMemory,
    private val store: ScoreStore,
    private val host: Host,
    private val port: Int = PORT,
    private val allowLoopback: Boolean = false,
) {
    interface Host {
        /** 手机浏览器打开的页面。 */
        fun page(): ByteArray

        /** 识别帧率等状态，不含画面。 */
        fun status(): JSONObject
        fun settings(): JSONObject
        fun applySettings(json: JSONObject)
    }

    private val worker = Executors.newSingleThreadExecutor { Thread(it, "lan-sync").apply { isDaemon = true } }
    private val syncQueued = AtomicBoolean()
    private val guard = CodeGuard()
    private var server: HttpServer? = null
    private var visible = false

    @Volatile
    private var message = ""

    val device: String = memory.lanDevice ?: ("电视-" + randomText("0123456789ABCDEF", 4)).also { memory.lanDevice = it }

    val code: String
        @Synchronized get() = memory.lanCode ?: randomText("0123456789", 6).also { memory.lanCode = it }

    val boundPort: Int?
        @Synchronized get() = server?.port

    @Synchronized
    fun setVisible(value: Boolean) {
        visible = value
        update()
    }

    @Synchronized
    fun setEnabled(value: Boolean) {
        memory.lanEnabled = value
        // 重新打开时换访问码，之前知道访问码的设备不再能连。
        if (!value) memory.lanCode = null
        update()
    }

    @Synchronized
    private fun update() {
        val wanted = visible && memory.lanEnabled
        if (wanted && server == null) {
            try {
                server = HttpServer(port, ::handle).also { it.start() }
                message = ""
                sync()
            } catch (e: IOException) {
                message = "无法启动网络服务：${e.message}"
            }
        } else if (!wanted) {
            server?.stop()
            server = null
        }
    }

    /** 游戏里网络设置页显示的内容。 */
    fun state(): JSONObject {
        val ip = LanAddress.own()
        return JSONObject()
            .put("enabled", memory.lanEnabled)
            .put("device", device)
            .put("code", if (memory.lanEnabled) code else "")
            .put("url", boundPort?.let { p -> ip?.let { "http://$it:$p" } } ?: "")
            .put("peer", memory.lanPeer?.substringBefore(' ') ?: "")
            .put("message", message)
    }

    fun forgetPeer() {
        memory.lanPeer = null
        message = ""
    }

    /** 后台和已配对的电视同步；没有配对或没开启时什么也不做。 */
    fun sync() {
        if (!memory.lanEnabled || memory.lanPeer == null || !syncQueued.compareAndSet(false, true)) return
        worker.execute {
            syncQueued.set(false)
            val (address, code) = memory.lanPeer?.split(' ', limit = 2) ?: return@execute
            message = try {
                val added = exchange(LanAddress.parse(address, allowLoopback) ?: throw BadRequest("地址无效"), code)
                "已同步，新增 $added 条成绩"
            } catch (e: BadRequest) {
                "同步失败：${e.message}"
            }
        }
    }

    // —— 对外接口 ——

    private fun handle(request: Request): Response {
        val route = "${request.method} ${request.path}"
        if (route == "GET /") return Response(200, "text/html; charset=utf-8", host.page())
        when (guard.check(request.header("X-Code"), code)) {
            CodeGuard.Result.WRONG -> return error(403, "访问码不对")
            CodeGuard.Result.LOCKED -> return error(429, "访问码错误次数过多，请一分钟后再试")
            CodeGuard.Result.OK -> Unit
        }
        return try {
            when (route) {
                "GET /api/status" -> json(host.status().put("device", device).put("lan", state()))
                "GET /api/results" -> json(JSONObject().put("results", Scores.export(store, device)))
                "GET /api/settings" -> json(host.settings())
                "PUT /api/settings" -> {
                    host.applySettings(JSONObject(request.body))
                    json(JSONObject().put("ok", true))
                }
                "POST /api/sync" -> json(receive(JSONObject(request.body)))
                "POST /api/pair" -> json(pair(JSONObject(request.body)))
                else -> error(404, "没有这个地址")
            }
        } catch (e: BadRequest) {
            error(400, e.message.orEmpty())
        } catch (e: JSONException) {
            error(400, "内容格式不对")
        }
    }

    /** 另一台电视发来它的成绩；合并后把全部成绩回给它。 */
    private fun receive(body: JSONObject): JSONObject {
        if (body.optString("device") == device) throw BadRequest("这是本机的地址，请填另一台电视的")
        val added = store.mergeResults(incoming(body.optJSONArray("results")))
        if (added > 0) message = "收到另一台电视的 $added 条成绩"
        return JSONObject().put("device", device).put("results", Scores.export(store, device))
    }

    private fun pair(body: JSONObject): JSONObject {
        val address = LanAddress.parse(body.optString("address"), allowLoopback)
            ?: throw BadRequest("地址不对，应类似 192.168.1.20")
        val code = body.optString("code").trim()
        if (!CODE.matches(code)) throw BadRequest("访问码是 6 位数字")
        val added = exchange(address, code)
        memory.lanPeer = "$address $code"
        message = "已配对，新增 $added 条成绩"
        return JSONObject().put("added", added)
    }

    private fun exchange(address: LanAddress, code: String): Int {
        val body = JSONObject().put("device", device).put("results", Scores.export(store, device))
        val reply = post("http://$address/api/sync", code, body)
        return store.mergeResults(incoming(reply.optJSONArray("results")))
    }

    /** 本机的成绩绕一圈回来时不当成别人的。uid 已能去重，这里防止本机清空数据后混入。 */
    private fun incoming(results: JSONArray?) = Scores.parse(results).filter { it.getString("device") != device }

    private fun post(url: String, code: String, body: JSONObject): JSONObject {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 3000
            connection.readTimeout = 5000
            connection.instanceFollowRedirects = false
            connection.doOutput = true
            connection.setRequestProperty("X-Code", code)
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
            when (connection.responseCode) {
                200 -> Unit
                403 -> throw BadRequest("另一台电视的访问码不对")
                429 -> throw BadRequest("访问码错误次数过多，请一分钟后再试")
                400 -> throw BadRequest(connection.errorStream?.reader()?.use { JSONObject(it.readText()).optString("error") } ?: "被拒绝")
                else -> throw BadRequest("另一台电视返回 ${connection.responseCode}")
            }
            return JSONObject(connection.inputStream.reader().use { it.readText() })
        } catch (e: IOException) {
            throw BadRequest("连不上另一台电视，请确认它已打开游戏和局域网功能")
        } catch (e: JSONException) {
            throw BadRequest("另一台电视的回复格式不对")
        } finally {
            connection.disconnect()
        }
    }

    private fun json(body: JSONObject) = Response(200, JSON, body.toString().toByteArray())

    private fun error(status: Int, reason: String) =
        Response(status, JSON, JSONObject().put("error", reason).toString().toByteArray())

    companion object {
        const val PORT = 8686
        private const val JSON = "application/json; charset=utf-8"
        private val CODE = Regex("\\d{6}")
        private val random = SecureRandom()

        private fun randomText(alphabet: String, length: Int) =
            (1..length).map { alphabet[random.nextInt(alphabet.length)] }.joinToString("")
    }
}

/** 核对访问码；连续输错后锁一分钟，防止逐个试出来。 */
private class CodeGuard {
    enum class Result { OK, WRONG, LOCKED }

    private var failures = 0
    private var lockedUntil = 0L

    @Synchronized
    fun check(given: String?, expected: String): Result {
        val now = System.nanoTime()
        if (failures >= MAX_FAILURES) {
            if (now < lockedUntil) return Result.LOCKED
            failures = 0
        }
        if (given != null && MessageDigest.isEqual(given.toByteArray(), expected.toByteArray())) {
            failures = 0
            return Result.OK
        }
        // 没带访问码只是还没输入，不算猜错。
        if (!given.isNullOrEmpty() && ++failures >= MAX_FAILURES) lockedUntil = now + LOCK_NS
        return Result.WRONG
    }

    private companion object {
        const val MAX_FAILURES = 10
        const val LOCK_NS = 60_000_000_000L
    }
}
