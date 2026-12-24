package com.crazyfruits.tv.lan

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class Request(val method: String, val path: String, private val headers: Map<String, String>, val body: String) {
    fun header(name: String): String? = headers[name.lowercase()]
}

class Response(val status: Int, val type: String, val body: ByteArray)

/**
 * 只够局域网页面使用的小型 HTTP 服务：每个连接处理一个请求，大小和时间都有上限，
 * 对方不守规矩时断开，不会拖慢游戏。
 */
class HttpServer(port: Int, private val handler: (Request) -> Response) {
    private val socket = ServerSocket().apply {
        reuseAddress = true
        bind(InetSocketAddress(port))
    }
    private val workers = ThreadPoolExecutor(0, WORKERS, 10, TimeUnit.SECONDS, LinkedBlockingQueue(QUEUE)).apply {
        corePoolSize = WORKERS
        allowCoreThreadTimeOut(true)
    }

    val port: Int get() = socket.localPort

    fun start() {
        thread(name = "lan-http", isDaemon = true) {
            while (!socket.isClosed) {
                val client = try {
                    socket.accept()
                } catch (e: IOException) {
                    continue
                }
                try {
                    workers.execute { serve(client) }
                } catch (e: RejectedExecutionException) {
                    client.close()
                }
            }
        }
    }

    fun stop() {
        socket.close()
        workers.shutdownNow()
    }

    private fun serve(client: Socket) {
        try {
            client.use {
                it.soTimeout = READ_TIMEOUT_MS
                val response = try {
                    handler(read(it.getInputStream()))
                } catch (e: BadRequest) {
                    Response(400, "text/plain; charset=utf-8", e.message.orEmpty().toByteArray())
                }
                it.getOutputStream().write(encode(response))
                it.getOutputStream().flush()
            }
        } catch (e: IOException) {
            // 对方断开或超时，没有需要处理的。
        }
    }

    private fun encode(r: Response): ByteArray {
        val head = "HTTP/1.1 ${r.status} ${REASONS[r.status] ?: "Error"}\r\n" +
            "Content-Type: ${r.type}\r\nContent-Length: ${r.body.size}\r\nConnection: close\r\n" +
            "Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\n\r\n"
        return head.toByteArray(Charsets.ISO_8859_1) + r.body
    }

    private fun read(input: InputStream): Request {
        val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(REQUEST_TIMEOUT_MS)
        val lines = readHead(input, deadline).split("\r\n")
        val first = lines[0].split(' ')
        if (first.size != 3) throw BadRequest("请求格式不对")
        val headers = lines.drop(1).filter { ':' in it }
            .associate { it.substringBefore(':').trim().lowercase() to it.substringAfter(':').trim() }
        val length = headers["content-length"]?.let { it.toIntOrNull() ?: -1 } ?: 0
        if (length !in 0..MAX_BODY) throw BadRequest("内容过大")
        val body = ByteArray(length)
        var at = 0
        while (at < length) {
            val n = input.read(body, at, length - at)
            if (n < 0 || System.nanoTime() > deadline) throw BadRequest("内容不完整")
            at += n
        }
        return Request(first[0], first[1].substringBefore('?'), headers, String(body, Charsets.UTF_8))
    }

    private fun readHead(input: InputStream, deadline: Long): String {
        val out = ByteArrayOutputStream()
        var matched = 0
        while (matched < HEAD_END.length) {
            val b = input.read()
            if (b < 0 || out.size() >= MAX_HEAD || System.nanoTime() > deadline) throw BadRequest("请求不完整")
            out.write(b)
            matched = if (b == HEAD_END[matched].code) matched + 1 else if (b == HEAD_END[0].code) 1 else 0
        }
        return out.toString("ISO-8859-1").dropLast(HEAD_END.length)
    }

    private companion object {
        const val WORKERS = 3
        const val QUEUE = 16
        const val READ_TIMEOUT_MS = 3000
        const val REQUEST_TIMEOUT_MS = 10_000L
        const val MAX_HEAD = 8192
        const val MAX_BODY = 1_000_000
        const val HEAD_END = "\r\n\r\n"
        val REASONS = mapOf(200 to "OK", 400 to "Bad Request", 403 to "Forbidden", 404 to "Not Found", 429 to "Too Many Requests")
    }
}

/** 请求本身有问题，原因可以直接告诉对方。 */
class BadRequest(message: String) : Exception(message)
