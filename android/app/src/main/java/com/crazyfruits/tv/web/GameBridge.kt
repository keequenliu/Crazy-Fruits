package com.crazyfruits.tv.web

import android.webkit.JavascriptInterface
import com.crazyfruits.tv.storage.AppSettings
import com.crazyfruits.tv.storage.GameDatabase
import org.json.JSONObject

/** 注入网页的 window.CrazyFruitsNative，方法与 shared/interfaces/platform.ts 的 NativeApi 对应。在 WebView 的后台线程被调用。 */
class GameBridge(
    private val db: GameDatabase,
    private val settings: AppSettings,
    private val host: Host,
) {
    interface Host {
        fun startCamera(players: Int)
        fun stopCamera()
        fun openDiagnostics()
        fun exitApp()
    }

    @JavascriptInterface
    fun startCamera(players: Int) = host.startCamera(players.coerceIn(1, 2))

    @JavascriptInterface
    fun stopCamera() = host.stopCamera()

    @JavascriptInterface
    fun loadSettings(): String = settings.gameJson

    @JavascriptInterface
    fun saveSettings(json: String) {
        settings.gameJson = json
    }

    @JavascriptInterface
    fun saveResult(json: String) = db.saveResult(JSONObject(json))

    @JavascriptInterface
    fun topResults(limit: Int, players: Int): String = db.topResults(limit, players).toString()

    @JavascriptInterface
    fun stats(players: Int): String = db.stats(players).toString()

    @JavascriptInterface
    fun openDiagnostics() = host.openDiagnostics()

    @JavascriptInterface
    fun exitApp() = host.exitApp()
}
