package com.dhyan.app.sync

import java.net.URI

object RelayEndpoint {
    /** The port of the relay built into the desktop app. */
    const val LOCAL_PORT = 47823

    /** wss anywhere. Plain ws only to a private network address, where frames are still encrypted end to end. */
    fun isAllowed(value: String, debug: Boolean): Boolean = runCatching {
        val uri = URI(value)
        uri.userInfo == null && uri.query == null && uri.fragment == null && uri.path == "/ws" &&
            !uri.host.isNullOrBlank() && (uri.scheme == "wss" || uri.scheme == "ws" &&
            (isPrivateLan(uri.host) || debug && uri.host in setOf("localhost", "127.0.0.1", "10.0.2.2")))
    }.getOrDefault(false)

    /** A literal private IPv4 address, the kind a home or office network hands out. Names do not count. */
    fun isPrivateLan(host: String): Boolean {
        val parts = host.split(".")
        if (parts.size != 4) return false
        val n = parts.map { part ->
            part.takeIf { it.length in 1..3 && it.all(Char::isDigit) }?.toInt()?.takeIf { it <= 255 } ?: return false
        }
        return n[0] == 10 || (n[0] == 192 && n[1] == 168) || (n[0] == 172 && n[1] in 16..31)
    }

    /** Lets the person type only the address the laptop shows, such as 192.168.1.20. */
    fun fromInput(value: String): String {
        val text = value.trim()
        val host = text.substringBefore(':')
        if (!isPrivateLan(host)) return text
        val port = if (':' in text) text.substringAfter(':').toIntOrNull() ?: return text else LOCAL_PORT
        return "ws://$host:$port/ws"
    }

    /** What to show in the address field for a saved URL. */
    fun forDisplay(url: String): String {
        val host = runCatching { URI(url).host }.getOrNull() ?: return url
        return if (url == "ws://$host:$LOCAL_PORT/ws") host else url
    }
}
