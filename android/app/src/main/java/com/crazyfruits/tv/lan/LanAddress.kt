package com.crazyfruits.tv.lan

import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketException

/** 局域网里一台电视的地址。 */
data class LanAddress(val ip: String, val port: Int) {
    override fun toString() = "$ip:$port"

    companion object {
        private val FORMAT = Regex("""(?:https?://)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?/?""")

        /** 只接受 192.168.x.x、10.x.x.x 这类内网地址，成绩不会发到外网。 */
        fun parse(text: String, allowLoopback: Boolean = false): LanAddress? {
            val groups = FORMAT.matchEntire(text.trim())?.groupValues ?: return null
            val parts = groups.subList(1, 5).map { it.toInt() }
            val port = groups[5].ifEmpty { LanService.PORT.toString() }.toInt()
            if (parts.any { it > 255 } || port !in 1..65535) return null
            val address = InetAddress.getByAddress(ByteArray(4) { parts[it].toByte() })
            if (!address.isSiteLocalAddress && !(allowLoopback && address.isLoopbackAddress)) return null
            return LanAddress(parts.joinToString("."), port)
        }

        /** 本机的内网地址；有线和无线优先于虚拟网卡。没有联网时为空。 */
        fun own(): String? = try {
            NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
                .filter { it.isUp && !it.isLoopback }
                .sortedBy { n -> listOf("eth", "wlan").indexOfFirst { n.name.startsWith(it) }.let { if (it < 0) 9 else it } }
                .flatMap { it.inetAddresses.toList() }
                .firstOrNull { it is Inet4Address && it.isSiteLocalAddress }?.hostAddress
        } catch (e: SocketException) {
            null
        }
    }
}
