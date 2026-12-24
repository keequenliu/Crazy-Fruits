package com.crazyfruits.tv.web

import android.webkit.JavascriptInterface
import com.crazyfruits.tv.lan.LanService
import com.crazyfruits.tv.storage.AppSettings
import com.crazyfruits.tv.storage.GameDatabase
import org.json.JSONObject

/** 注入网页的 window.CrazyFruitsNative，方法与 shared/interfaces/platform.ts 的 NativeApi 对应。在 WebView 的后台线程被调用。 */
class GameBridge(
    private val db: GameDatabase,
    private val settings: AppSettings,
    private val lan: LanService,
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
    fun saveResult(json: String) {
        db.saveResult(JSONObject(json))
        lan.sync()
    }

    @JavascriptInterface
    fun topResults(limit: Int, mode: String, players: Int): String = db.topResults(limit, mode, players).toString()

    @JavascriptInterface
    fun stats(mode: String, players: Int): String = db.stats(mode, players).toString()

    @JavascriptInterface
    fun lanState(): String = lan.state().toString()

    @JavascriptInterface
    fun setLanEnabled(enabled: Boolean) = lan.setEnabled(enabled)

    @JavascriptInterface
    fun syncNow() = lan.sync()

    @JavascriptInterface
    fun forgetPeer() = lan.forgetPeer()

    @JavascriptInterface
    fun openDiagnostics() = host.openDiagnostics()

    @JavascriptInterface
    fun exitApp() = host.exitApp()
}
